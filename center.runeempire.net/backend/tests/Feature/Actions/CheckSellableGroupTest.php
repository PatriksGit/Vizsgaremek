<?php

namespace Tests\Feature\Actions;

use App\Actions\CheckSellableGroup;
use App\Exceptions\Ranks\LuckPermsUnavailable;
use App\Support\PluginDatabase;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Which LuckPerms group a new rank may sell: it exists, has its own weight
 * between 1 and the maximum, and neither it nor any group it inherits gives
 * staff power. The walk ignores server, world, contexts and expiry on purpose
 * (fail closed).
 */
class CheckSellableGroupTest extends TestCase
{
    use LazilyRefreshDatabase;

    /**
     * A luckperms_groups row plus permission rows. A bare string row is a
     * value 1, global, permanent node; an array is the node's columns.
     *
     * @param  list<string|array<string, mixed>>  $rows
     */
    private function group(string $name, array $rows = []): void
    {
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => $name]);

        foreach ($rows as $row) {
            $row = is_string($row) ? ['permission' => $row] : $row;
            PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert($row + [
                'name' => $name, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
            ]);
        }
    }

    private function check(string $group = 'caster'): void
    {
        app(CheckSellableGroup::class)->handle($group);
    }

    private function assertRefused(string $message): void
    {
        try {
            $this->check();
        } catch (ValidationException $e) {
            $this->assertSame([$message], $e->errors()['group']);

            return;
        }

        $this->fail('The group was accepted.');
    }

    /** @return array<string, array{list<string|array<string, mixed>>, list<array{string, list<string|array<string, mixed>>}>}> */
    public static function acceptedGroups(): array
    {
        return [
            'weight 10' => [['weight.10'], []],
            'the lowest weight' => [['weight.1'], []],
            'the highest weight' => [['weight.50'], []],
            'an inherited group of weight 0' => [['weight.14', 'group.default'], [['default', ['weight.0']]]],
            'a star with value 0' => [['weight.10', ['permission' => '*', 'value' => 0]], []],
            'a LiteBans node with value 0' => [['weight.10', ['permission' => 'litebans.mute', 'value' => 0]], []],
            'the switched off luckperms node every player has' => [['weight.14', 'group.default'], [['default', [['permission' => 'luckperms', 'value' => 0]]]]],
            'a cycle of harmless groups' => [['weight.10', 'group.b'], [['b', ['group.caster']]]],
        ];
    }

    /**
     * @param  list<string|array<string, mixed>>  $rows
     * @param  list<array{string, list<string|array<string, mixed>>}>  $others
     */
    #[DataProvider('acceptedGroups')]
    public function test_accepts(array $rows, array $others): void
    {
        $this->group('caster', $rows);
        foreach ($others as [$name, $otherRows]) {
            $this->group($name, $otherRows);
        }

        $this->check();

        $this->addToAssertionCount(1);
    }

    public function test_a_missing_group_is_refused(): void
    {
        $this->assertRefused('Nincs ilyen csoport a LuckPermsben.');
    }

    public function test_a_group_differing_only_in_case_is_refused(): void
    {
        $this->group('Caster', ['weight.10']);

        $this->assertRefused('Nincs ilyen csoport a LuckPermsben.');
    }

    /** @return array<string, array{list<string|array<string, mixed>>, string}> */
    public static function weightRefusals(): array
    {
        return [
            'no weight' => [[], 'nincs, a határ 50'],
            'weight 0' => [['weight.0'], '0, a határ 50'],
            'weight 51' => [['weight.51'], '51, a határ 50'],
            'the largest weight node counts' => [['weight.10', 'weight.70'], '70, a határ 50'],
            'a server-bound weight counts' => [['weight.10', ['permission' => 'weight.70', 'server' => 'survival']], '70, a határ 50'],
            'an expired weight counts' => [['weight.10', ['permission' => 'weight.70', 'expiry' => 1]], '70, a határ 50'],
        ];
    }

    /** @param list<string|array<string, mixed>> $rows */
    #[DataProvider('weightRefusals')]
    public function test_weight_refusals(array $rows, string $detail): void
    {
        $this->group('caster', $rows);

        $this->assertRefused("Ez a csoport nem adható el (súly: {$detail}).");
    }

    public function test_the_maximum_weight_comes_from_the_config(): void
    {
        config(['management.ranks.max_weight' => 20]);
        $this->group('caster', ['weight.30']);

        $this->assertRefused('Ez a csoport nem adható el (súly: 30, a határ 20).');
    }

    /** @return array<string, array{list<string|array<string, mixed>>, list<array{string, list<string|array<string, mixed>>}>}> */
    public static function staffGroups(): array
    {
        return [
            'a star on the group' => [['*'], []],
            'a star bound by contexts' => [[['permission' => '*', 'contexts' => '{"server":["lobby"]}']], []],
            'an expired star' => [[['permission' => '*', 'expiry' => 1]], []],
            'the management node' => [['runecenter.management'], []],
            'a LuckPerms node' => [['luckperms.user.parent.add'], []],
            'every LuckPerms node' => [['luckperms.*'], []],
            'a LiteBans node' => [['litebans.mute'], []],
            'every LiteBans node' => [['litebans.*'], []],
            'a node typed in capitals' => [['LiteBans.Ban'], []],
            'an inherited group with a LiteBans node' => [['group.helper'], [['helper', ['weight.20', 'litebans.kick']]]],
            'an inherited group with a star' => [['group.helper'], [['helper', ['*']]]],
            'that link bound to a server' => [[['permission' => 'group.helper', 'server' => 'survival']], [['helper', ['*']]]],
            'that link expired' => [[['permission' => 'group.helper', 'expiry' => 1]], [['helper', ['*']]]],
            'that link with value 0' => [[['permission' => 'group.helper', 'value' => 0]], [['helper', ['*']]]],
            'two levels deep' => [['group.mid'], [['mid', ['group.helper']], ['helper', ['runecenter.management']]]],
            'an inherited group of weight 100' => [['group.mid'], [['mid', ['weight.100']]]],
        ];
    }

    /**
     * @param  list<string|array<string, mixed>>  $rows
     * @param  list<array{string, list<string|array<string, mixed>>}>  $others
     */
    #[DataProvider('staffGroups')]
    public function test_staff_refusals(array $rows, array $others): void
    {
        $this->group('caster', ['weight.10', ...$rows]);
        foreach ($others as [$name, $otherRows]) {
            $this->group($name, $otherRows);
        }

        $this->assertRefused('Ez a csoport staff-jogot ad, nem adható el.');
    }

    public function test_unreadable_luckperms_is_unavailable_and_reported(): void
    {
        Exceptions::fake();
        config(['database.plugins.luckperms' => 'center_missing_test']);

        try {
            $this->check();
            $this->fail('LuckPermsUnavailable was not thrown.');
        } catch (LuckPermsUnavailable $e) {
            $this->assertInstanceOf(QueryException::class, $e->getPrevious());
        }

        Exceptions::assertReported(QueryException::class);
    }
}
