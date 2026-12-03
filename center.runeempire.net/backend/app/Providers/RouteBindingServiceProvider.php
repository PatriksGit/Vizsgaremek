<?php

namespace App\Providers;

use App\Exceptions\Players\PlayerNotFound;
use App\Exceptions\Ranks\RankNotFound;
use App\Models\Account;
use App\Models\Rank;
use App\Support\RankImages;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/**
 * How route parameters find their models. Here, not in routes/api.php:
 * with `php artisan route:cache` (run on deploy) the route files are never
 * loaded, so a Route::bind there would be lost and {player} would fall back
 * to finding the account by its id.
 */
class RouteBindingServiceProvider extends ServiceProvider
{
    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Every {player} follows Account::NAME_PATTERN; anything else is a 404 before the binding below.
        // A global pattern joins each route when it is made, so route:cache keeps it.
        Route::pattern('player', '[A-Za-z0-9_]{3,16}');

        // {player} is a player name, looked up the way accounts store it (lowercase); none is players.not_found.
        Route::bind('player', fn (string $name): Account => Account::query()->where('username', Account::usernameFor($name))->first()
            ?? throw new PlayerNotFound);

        // {rank} is a LuckPerms group (lowercase letters, digits and _ + . -); anything else is a 404 before the binding.
        Route::pattern('rank', '[a-z0-9_+.\-]{1,64}');

        // {rank} finds the rank by its group; none is ranks.not_found.
        Route::bind('rank', fn (string $group): Rank => Rank::query()->where('group', $group)->first()
            ?? throw new RankNotFound);

        // {rankImage} is a generated image file name; anything else is a 404 before the controller.
        Route::pattern('rankImage', RankImages::FILE_PATTERN);
    }
}
