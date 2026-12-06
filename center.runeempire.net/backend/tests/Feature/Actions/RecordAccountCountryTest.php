<?php

namespace Tests\Feature\Actions;

use App\Actions\RecordAccountCountry;
use App\Models\Account;
use App\Models\AccountCountry;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The country Cloudflare reports (CF-IPCountry) is stored once per account,
 * and only when it is a real two-letter country code.
 */
class RecordAccountCountryTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function requestFrom(?string $country): Request
    {
        return Request::create('/', 'POST', server: $country === null ? [] : ['HTTP_CF_IPCOUNTRY' => $country]);
    }

    public function test_a_valid_code_is_stored(): void
    {
        $account = Account::factory()->create();

        (new RecordAccountCountry)->handle($account, $this->requestFrom('HU'));

        $this->assertSame(1, AccountCountry::query()->count());
        $this->assertSame('HU', AccountCountry::query()->find($account->id)?->country);
    }

    public function test_a_lower_case_code_is_upper_cased(): void
    {
        $account = Account::factory()->create();

        (new RecordAccountCountry)->handle($account, $this->requestFrom('ro'));

        $this->assertSame('RO', AccountCountry::query()->find($account->id)?->country);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function unknownValues(): array
    {
        return [
            'Cloudflare unknown' => ['XX'],
            'Tor' => ['T1'],
            'three letters' => ['HUN'],
            'one letter' => ['H'],
            'empty' => [''],
            'digit' => ['1A'],
            'trailing space' => ['hu '],
        ];
    }

    #[DataProvider('unknownValues')]
    public function test_unknown_values_store_nothing(string $value): void
    {
        $account = Account::factory()->create();

        (new RecordAccountCountry)->handle($account, $this->requestFrom($value));

        $this->assertSame(0, AccountCountry::query()->count());
    }

    public function test_no_header_stores_nothing(): void
    {
        $account = Account::factory()->create();

        (new RecordAccountCountry)->handle($account, $this->requestFrom(null));

        $this->assertSame(0, AccountCountry::query()->count());
    }

    public function test_the_first_country_stays(): void
    {
        $account = Account::factory()->create();

        (new RecordAccountCountry)->handle($account, $this->requestFrom('HU'));
        (new RecordAccountCountry)->handle($account, $this->requestFrom('DE'));

        $this->assertSame(1, AccountCountry::query()->count());
        $this->assertSame('HU', AccountCountry::query()->find($account->id)?->country);
    }
}
