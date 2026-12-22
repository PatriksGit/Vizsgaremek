<?php

namespace Tests\Feature\Config;

use Tests\TestCase;

/**
 * config/management.php (2026-11-23): an empty, zero or mistyped
 * MANAGEMENT_SESSION_MINUTES is the default 30 minutes, any other value is
 * clamped to 1..120 and never outlasts the website session; FRONTEND_URL
 * left out means the site itself (APP_URL, production's one origin); an
 * empty, zero, negative or mistyped RANKS_MAX_SELLABLE_WEIGHT is 50.
 */
class ManagementConfigTest extends TestCase
{
    private function sessionMinutes(string $value, string $sessionLifetime = '120'): mixed
    {
        return $this->configWith('management.php', ['MANAGEMENT_SESSION_MINUTES' => $value, 'SESSION_LIFETIME' => $sessionLifetime])['session_minutes'];
    }

    public function test_an_empty_zero_or_mistyped_session_length_is_the_default_30_minutes(): void
    {
        $this->assertSame(30, $this->sessionMinutes(''));
        $this->assertSame(30, $this->sessionMinutes('0'));
        $this->assertSame(30, $this->sessionMinutes('harminc'));
        $this->assertSame(45, $this->sessionMinutes('45'));
    }

    public function test_the_session_length_is_clamped_to_1_to_120_minutes(): void
    {
        $this->assertSame(1, $this->sessionMinutes('-5'));
        $this->assertSame(120, $this->sessionMinutes('500'));
    }

    public function test_the_session_length_never_outlasts_the_website_session(): void
    {
        $this->assertSame(20, $this->sessionMinutes('30', '20'));
        // An empty SESSION_LIFETIME is the session's own default 120.
        $this->assertSame(90, $this->sessionMinutes('90', ''));
    }

    public function test_the_frontend_url_defaults_to_the_app_url(): void
    {
        $this->assertSame('https://center.runeempire.net', $this->configWith('management.php', ['FRONTEND_URL' => null, 'APP_URL' => 'https://center.runeempire.net'])['frontend_url']);
        $this->assertSame('https://center.runeempire.net', $this->configWith('management.php', ['FRONTEND_URL' => '', 'APP_URL' => 'https://center.runeempire.net'])['frontend_url']);
    }

    public function test_a_set_frontend_url_wins_without_its_trailing_slash(): void
    {
        $this->assertSame('http://localhost:5173', $this->configWith('management.php', ['FRONTEND_URL' => 'http://localhost:5173/', 'APP_URL' => 'http://localhost:8000'])['frontend_url']);
    }

    public function test_an_empty_zero_negative_or_mistyped_max_sellable_weight_is_the_default_50(): void
    {
        foreach (['', '0', '-3', 'abc'] as $value) {
            $this->assertSame(50, $this->configWith('management.php', ['RANKS_MAX_SELLABLE_WEIGHT' => $value])['ranks']['max_weight'], "value '{$value}'");
        }
        $this->assertSame(50, $this->configWith('management.php', ['RANKS_MAX_SELLABLE_WEIGHT' => null])['ranks']['max_weight']);
    }

    public function test_a_set_max_sellable_weight_is_kept(): void
    {
        $this->assertSame(20, $this->configWith('management.php', ['RANKS_MAX_SELLABLE_WEIGHT' => '20'])['ranks']['max_weight']);
        $this->assertSame(1, $this->configWith('management.php', ['RANKS_MAX_SELLABLE_WEIGHT' => '1'])['ranks']['max_weight']);
    }
}
