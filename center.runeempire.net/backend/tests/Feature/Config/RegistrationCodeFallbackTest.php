<?php

namespace Tests\Feature\Config;

use Tests\TestCase;

/**
 * Review 2026-11-17, K2: the operator leaves REGISTRATION_CODE_EXPIRES_MINUTES or
 * REGISTRATION_CODE_MAX_ATTEMPTS empty in .env (or types a non-number). Like
 * REGISTRATION_CODE_LENGTH, they fall back to their defaults (15 minutes, 5 wrong codes)
 * instead of the clamp's minimum 1: a 1-minute code expires before most players read
 * the mail, and one typo would cancel it.
 */
class RegistrationCodeFallbackTest extends TestCase
{
    public function test_an_empty_or_mistyped_expiry_is_the_default_15_minutes(): void
    {
        $this->assertSame(15, $this->configWith('auth.php', ['REGISTRATION_CODE_EXPIRES_MINUTES' => ''])['registration_code']['expires_minutes']);
        $this->assertSame(15, $this->configWith('auth.php', ['REGISTRATION_CODE_EXPIRES_MINUTES' => 'tizenöt'])['registration_code']['expires_minutes']);
        $this->assertSame(30, $this->configWith('auth.php', ['REGISTRATION_CODE_EXPIRES_MINUTES' => '30'])['registration_code']['expires_minutes']);
    }

    public function test_an_empty_or_mistyped_attempt_limit_is_the_default_5(): void
    {
        $this->assertSame(5, $this->configWith('auth.php', ['REGISTRATION_CODE_MAX_ATTEMPTS' => ''])['registration_code']['max_attempts']);
        $this->assertSame(5, $this->configWith('auth.php', ['REGISTRATION_CODE_MAX_ATTEMPTS' => 'öt'])['registration_code']['max_attempts']);
        $this->assertSame(3, $this->configWith('auth.php', ['REGISTRATION_CODE_MAX_ATTEMPTS' => '3'])['registration_code']['max_attempts']);
        $this->assertSame(255, $this->configWith('auth.php', ['REGISTRATION_CODE_MAX_ATTEMPTS' => '9999'])['registration_code']['max_attempts']);
    }
}
