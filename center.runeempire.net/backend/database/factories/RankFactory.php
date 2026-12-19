<?php

namespace Database\Factories;

use App\Models\Rank;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Rank>
 */
class RankFactory extends Factory
{
    /**
     * Define the model's default state: a year-round rank without a GIF.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'group' => fake()->unique()->lexify('rank????'),
            'name' => fake()->word(),
            'details' => "## Globális\n- Repülés\n- Napi rúna",
            'gif_url' => null,
            'prefix_url' => null,
            'season_ends_at' => null,
            'sort_order' => 0,
        ];
    }

    /**
     * Every created rank sells for 30 days at 1000 and 90 days at 2600 runes,
     * unless withPrices() gives it its own.
     */
    public function configure(): static
    {
        return $this->afterCreating(function (Rank $rank): void {
            $rank->prices()->createMany([['days' => 30, 'runes' => 1000], ['days' => 90, 'runes' => 2600]]);
        });
    }

    /**
     * The rank's own durations in place of the default two. Its callback is
     * added after configure()'s, so it runs after it and replaces those rows.
     *
     * @param  array<int, int>  $runesByDays  runes keyed by days
     */
    public function withPrices(array $runesByDays): static
    {
        return $this->afterCreating(function (Rank $rank) use ($runesByDays): void {
            $rank->prices()->delete();
            $rank->prices()->createMany(array_map(
                fn (int $days, int $runes): array => ['days' => $days, 'runes' => $runes],
                array_keys($runesByDays),
                $runesByDays,
            ));
        });
    }

    /**
     * A permanent rank: sold for good, at one price, in place of the default two durations.
     */
    public function permanent(int $runes): static
    {
        return $this->afterCreating(function (Rank $rank) use ($runes): void {
            $rank->prices()->delete();
            $rank->prices()->create(['days' => null, 'runes' => $runes]);
        });
    }
}
