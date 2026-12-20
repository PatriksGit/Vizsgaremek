<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * Whoever holds a copied session cookie must not be able to keep the owner from changing the password,
 * the action that throws the copy out.
 */
class CopiedSessionBlocksNoPasswordChangeTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
    }

    /** @param array<string, string> $from */
    private function login(array $from): string
    {
        $this->asBrowserWithSession('')->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], $from)->assertOk();

        return $this->lastSessionId();
    }

    /** @param array<string, string> $from */
    private function changePassword(string $session, string $current, array $from): int
    {
        return $this->asBrowserWithSession($session)->putJson('/api/auth/password', [
            'current_password' => $current,
            'password' => 'uj-titkos-jelszo',
            'password_confirmation' => 'uj-titkos-jelszo',
        ], $from)->getStatusCode();
    }

    public function test_a_stolen_session_does_not_keep_the_owner_from_the_password_change(): void
    {
        $thief = self::FROM_WEBSITE + ['X-Forwarded-For' => '203.0.113.1'];
        $owner = self::FROM_WEBSITE + ['X-Forwarded-For' => '198.51.100.7'];
        $stolen = $this->login($owner);
        $refused = 0;
        for ($minute = 0; $minute < 10; $minute++) {
            for ($i = 0; $i < 5; $i++) {
                $this->assertSame(422, $this->changePassword($stolen, 'rossz-jelszo', $thief));
            }
            // The owner logs in anew in another browser and types the right current password.
            $status = $this->changePassword($this->login($owner), 'regi-jelszo', $owner);
            if ($status === 204) {
                break;
            }
            $this->assertSame(429, $status);
            $refused++;
            $this->travel(61)->seconds();
        }

        $this->assertSame(0, $refused, "the owner's right password was refused in {$refused} of 10 minutes");
    }

    public function test_without_a_thief_the_owner_changes_the_password(): void
    {
        $owner = self::FROM_WEBSITE + ['X-Forwarded-For' => '198.51.100.7'];
        $stolen = $this->login($owner);

        $this->assertSame(204, $this->changePassword($this->login($owner), 'regi-jelszo', $owner));
        $this->asBrowserWithSession($stolen)->getJson('/api/auth/me', self::FROM_WEBSITE)->assertUnauthorized();
    }
}
