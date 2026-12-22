<?php

namespace Tests\Feature\Config;

use SimpleXMLElement;
use Tests\TestCase;

/**
 * A test never uses a value of the .env. Every
 * variable below changes a test's result, so phpunit.xml has to force it.
 */
class TestsUseNoEnvValueTest extends TestCase
{
    /** @return list<string> */
    private function forced(): array
    {
        $xml = new SimpleXMLElement((string) file_get_contents(base_path('phpunit.xml')));

        return array_map(fn (SimpleXMLElement $env): string => (string) $env['name'], $xml->xpath('//php/env[@force="true"]') ?: []);
    }

    public function test_every_rate_limit_and_setting_the_tests_read_is_forced(): void
    {
        preg_match_all('/^#?\s*(RATE_LIMITS_\w+)=/m', (string) file_get_contents(base_path('.env.example')), $limits);

        $this->assertSame([], array_values(array_diff([...$limits[1], 'APP_URL', 'APP_LOCALE', 'SESSION_LIFETIME'], $this->forced())));
    }

    public function test_the_databases_and_the_mailer_are_forced(): void
    {
        $this->assertSame([], array_values(array_diff(['DB_DATABASE', 'DB_GLOBAL_DATABASE', 'MAIL_MAILER'], $this->forced())));
    }
}
