<?php

namespace Tests\Feature\Config;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class TwoFactorKeyTest extends TestCase
{
    public function test_keeps_a_32_byte_standard_base64_key(): void
    {
        $key = base64_encode(str_repeat("\7", 32));

        $this->assertSame($key, $this->configWith('auth.php', ['TWOFA_SECRET_KEY' => $key])['two_factor']['key']);
    }

    /**
     * Anything else is "no key": 2FA is unavailable instead of encrypting with a broken key.
     *
     * @return array<string, array{string}>
     */
    public static function unusableKeys(): array
    {
        return [
            'empty' => [''],
            '16 bytes' => [base64_encode(str_repeat("\7", 16))],
            'not base64' => ['not a key!!'],
            'url-safe base64' => [strtr(base64_encode(str_repeat("\xfb", 32)), '+/', '-_')],
        ];
    }

    #[DataProvider('unusableKeys')]
    public function test_an_unusable_key_is_null(string $value): void
    {
        $this->assertNull($this->configWith('auth.php', ['TWOFA_SECRET_KEY' => $value])['two_factor']['key']);
    }
}
