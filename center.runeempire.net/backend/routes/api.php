<?php

use App\Http\Controllers\Auth\ChangePasswordController;
use App\Http\Controllers\Auth\DisableTwoFactorController;
use App\Http\Controllers\Auth\EnableTwoFactorController;
use App\Http\Controllers\Auth\ForgotPasswordController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\LoginTwoFactorController;
use App\Http\Controllers\Auth\LogoutController;
use App\Http\Controllers\Auth\MeController;
use App\Http\Controllers\Auth\ResetPasswordController;
use App\Http\Controllers\Auth\StartRegistrationController;
use App\Http\Controllers\Auth\StartTwoFactorSetupController;
use App\Http\Controllers\Auth\VerifyPasswordResetCodeController;
use App\Http\Controllers\Auth\VerifyRegistrationController;
use App\Http\Controllers\BuyRankController;
use App\Http\Controllers\DiscordWidgetController;
use App\Http\Controllers\Management\ChangePlayerEmailController;
use App\Http\Controllers\Management\ChangePlayerRunesController;
use App\Http\Controllers\Management\ChangeRankGifController;
use App\Http\Controllers\Management\ChangeRankPrefixController;
use App\Http\Controllers\Management\CreateRankController;
use App\Http\Controllers\Management\DeleteRankController;
use App\Http\Controllers\Management\DisablePlayerTwoFactorController;
use App\Http\Controllers\Management\GoogleCallbackController;
use App\Http\Controllers\Management\GoogleRedirectController;
use App\Http\Controllers\Management\ManagementActionsController;
use App\Http\Controllers\Management\ManagementLogoutController;
use App\Http\Controllers\Management\ManagementMeController;
use App\Http\Controllers\Management\ManagementOverviewController;
use App\Http\Controllers\Management\ManagementPlayerController;
use App\Http\Controllers\Management\ManagementPlayersController;
use App\Http\Controllers\Management\ManagementRankController;
use App\Http\Controllers\Management\ManagementRanksController;
use App\Http\Controllers\Management\RemoveRankGifController;
use App\Http\Controllers\Management\RemoveRankPrefixController;
use App\Http\Controllers\Management\UpdateRankController;
use App\Http\Controllers\MyFriendsController;
use App\Http\Controllers\MyRanksController;
use App\Http\Controllers\MyRuneLogController;
use App\Http\Controllers\MyStatsController;
use App\Http\Controllers\PlayerFriendsController;
use App\Http\Controllers\PlayerSearchController;
use App\Http\Controllers\PlayerSkinController;
use App\Http\Controllers\PlayerStatsController;
use App\Http\Controllers\RankImageController;
use App\Http\Controllers\RanksController;
use App\Http\Controllers\SendRunesController;
use App\Http\Middleware\ManagementPageErrors;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\AuthenticateSession;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;

// {player} in a path is a player name (RouteBindingServiceProvider), pinned there to
// Account::NAME_PATTERN for every route, so anything else is a 404 before the database is asked.

// Public, like Discord's own widget; cached, so Discord is asked at most once a minute (every 15 s while it fails).
// No session: it may wait for Discord, and a session's requests run one at a time (config/session.php).
Route::get('/discord-widget', DiscordWidgetController::class)
    ->withoutMiddleware(EnsureFrontendRequestsAreStateful::class)
    ->name('discord-widget');

// Public, like skins in game: a player's skin as a PNG, for heads and the 3D figure.
// The name follows Account::NAME_PATTERN; anything else is a 404 before the controller.
// No session either: a page asks for many at once.
Route::get('/players/{player}/skin', PlayerSkinController::class)
    ->withoutMiddleware(EnsureFrontendRequestsAreStateful::class)
    ->middleware('throttle:skins')
    ->name('players.skin');

// Public: an uploaded rank image (banner GIF or prefix PNG), served from the private rank-images disk.
// Left out of the stateful middleware so no session cookie rides on a file that is cached for a year.
Route::get('/rank-images/{rankImage}', RankImageController::class)
    ->withoutMiddleware(EnsureFrontendRequestsAreStateful::class)
    ->middleware('throttle:rank-images')
    ->name('rank-images');

// Public: the ranks the shop sells (edited on the Management's Rangok page).
Route::get('/ranks', RanksController::class)->name('ranks');

// Buying a rank with runes: RuneWeb gives it in game.
Route::post('/ranks/{rank}/purchase', BuyRankController::class)->middleware(['auth:sanctum', 'throttle:rank-purchase'])->name('ranks.purchase');

// The logged-in player's numbers and friends for the overview.
Route::get('/me/stats', MyStatsController::class)->middleware('auth:sanctum')->name('me.stats');
Route::get('/me/friends', MyFriendsController::class)->middleware('auth:sanctum')->name('me.friends');
// Which shop ranks the player holds and until when (the shop), and their rune history (the Napló).
Route::get('/me/ranks', MyRanksController::class)->middleware('auth:sanctum')->name('me.ranks');
Route::get('/me/rune-log', MyRuneLogController::class)->middleware(['auth:sanctum', 'throttle:rune-log'])->name('me.rune-log');
// Sending runes to another player (Átutalás).
Route::post('/me/rune-transfers', SendRunesController::class)->middleware(['auth:sanctum', 'throttle:rune-transfer'])->name('me.rune-transfers');

// The Játékosok page, only for logged-in players (owner, 2026-11-18): the name search and another
// player's profile, which shows what that player's overview shows.
Route::middleware('auth:sanctum')->prefix('players')->name('players.')->group(function () {
    Route::get('/', PlayerSearchController::class)->middleware('throttle:player-search')->name('search');
    // One counter for both: a profile asks for its stats and its friends together.
    Route::middleware('throttle:player-profile')->group(function () {
        Route::get('/{player}/stats', PlayerStatsController::class)->name('stats');
        Route::get('/{player}/friends', PlayerFriendsController::class)->name('friends');
    });
});

// The management area's Google sign-in, opened as full pages: every refusal is a redirect to the
// frontend (ManagementPageErrors). The session is started here explicitly: Google's callback
// carries Google's Referer, so statefulApi() would not start it. And statefulApi() is left out:
// on the redirect (the website's Referer) it would start the session a second time around this
// one, and the second cookie decryption gave the browser a new, empty session. Its
// AuthenticateSession comes along explicitly: it ends a session whose password was changed or
// reset elsewhere (bootstrap/app.php keeps it before auth:sanctum).
Route::prefix('management/google')->name('management.google.')
    ->withoutMiddleware(EnsureFrontendRequestsAreStateful::class)
    ->middleware([ManagementPageErrors::class, EncryptCookies::class, AddQueuedCookiesToResponse::class, StartSession::class, AuthenticateSession::class, 'auth:sanctum', 'throttle:management'])
    ->group(function () {
        Route::get('/redirect', GoogleRedirectController::class)->name('redirect');
        Route::get('/callback', GoogleCallbackController::class)->name('callback');
    });

// The management area's own state: normal SPA routes (unlike the Google pages above). /me makes
// the guard's own check (ManagementAccess) but answers "not signed in" instead of a 403; the logout
// needs only the website login. Every later management route sits in a group with the `management`
// middleware (the full guard): /me, the logout and google.* are the only routes without it.
Route::middleware('auth:sanctum')->prefix('management')->name('management.')->group(function () {
    Route::get('/me', ManagementMeController::class)->name('me');
    Route::post('/logout', ManagementLogoutController::class)->name('logout');
});

// The management tools (2026-11-26), all behind the full guard: the dashboard's numbers, the players
// table, a player's private details and the staff actions on them, and the staff log. The players
// table has its own limiter (its search box sends one request per letter); the rest share one.
Route::middleware(['auth:sanctum', 'management'])->prefix('management')->name('management.')->group(function () {
    Route::get('/players', ManagementPlayersController::class)->middleware('throttle:management-search')->name('players.index');

    Route::middleware('throttle:management-actions')->group(function () {
        Route::get('/overview', ManagementOverviewController::class)->name('overview');
        Route::get('/players/{player}', ManagementPlayerController::class)->name('players.show');
        Route::put('/players/{player}/email', ChangePlayerEmailController::class)->name('players.email');
        Route::delete('/players/{player}/two-factor', DisablePlayerTwoFactorController::class)->name('players.two-factor');
        Route::post('/players/{player}/runes', ChangePlayerRunesController::class)->name('players.runes');
        Route::get('/actions', ManagementActionsController::class)->name('actions');
        Route::get('/ranks', ManagementRanksController::class)->name('ranks.index');
        // Multipart (the GIF and the prefix image): uploads are POST only, PHP parses no multipart PUT body.
        Route::post('/ranks', CreateRankController::class)->name('ranks.store');
        Route::get('/ranks/{rank}', ManagementRankController::class)->name('ranks.show');
        Route::put('/ranks/{rank}', UpdateRankController::class)->name('ranks.update');
        // A new GIF or prefix image is a POST multipart too (a PUT answers 405); removing the GIF or the prefix has no body.
        Route::post('/ranks/{rank}/gif', ChangeRankGifController::class)->name('ranks.gif');
        Route::delete('/ranks/{rank}/gif', RemoveRankGifController::class)->name('ranks.gif.remove');
        Route::post('/ranks/{rank}/prefix', ChangeRankPrefixController::class)->name('ranks.prefix');
        Route::delete('/ranks/{rank}/prefix', RemoveRankPrefixController::class)->name('ranks.prefix.remove');
        Route::delete('/ranks/{rank}', DeleteRankController::class)->name('ranks.destroy');
    });
});

Route::prefix('auth')->name('auth.')->group(function () {
    Route::post('/register', StartRegistrationController::class)
        ->middleware('throttle:register')
        ->name('register');

    Route::post('/register/verify', VerifyRegistrationController::class)
        ->middleware('throttle:register-verify')
        ->name('register.verify');

    Route::post('/login', LoginController::class)
        ->middleware('throttle:login')
        ->name('login');

    // The second step of a 2FA account's login, on the session whose password checked out.
    Route::post('/login/two-factor', LoginTwoFactorController::class)
        ->middleware('throttle:two-factor')
        ->name('login.two-factor');

    // Open to guests: "not logged in" is an answer here, not an error.
    Route::get('/me', MeController::class)->name('me');

    // Forgotten password: open to guests and logged-in visitors alike.
    Route::post('/password/forgot', ForgotPasswordController::class)
        ->middleware('throttle:password-forgot')
        ->name('password.forgot');

    Route::post('/password/forgot/verify', VerifyPasswordResetCodeController::class)
        ->middleware('throttle:password-reset')
        ->name('password.forgot.verify');

    Route::post('/password/reset', ResetPasswordController::class)
        ->middleware('throttle:password-reset')
        ->name('password.reset');

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/logout', LogoutController::class)->name('logout');

        Route::put('/password', ChangePasswordController::class)
            ->middleware('throttle:password-change')
            ->name('password.update');

        // Switching 2FA on (a secret in the session, then the password and a code from the app) and off (a code).
        Route::middleware('throttle:two-factor')->prefix('two-factor')->name('two-factor.')->group(function () {
            Route::post('/setup', StartTwoFactorSetupController::class)->name('setup');
            // It checks the password too: no more guesses than the password change allows.
            Route::post('/enable', EnableTwoFactorController::class)->middleware('throttle:password-change')->name('enable');
            Route::post('/disable', DisableTwoFactorController::class)->name('disable');
        });
    });
});
