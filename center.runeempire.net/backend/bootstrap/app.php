<?php

use App\Exceptions\ApiErrorResponse;
use App\Http\Middleware\EnsureManagementAccess;
use App\Http\Middleware\LogOutBlockedAccounts;
use App\Http\Middleware\ManagementPageErrors;
use App\Http\Middleware\StartLiveSession;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Contracts\Cache\Factory as CacheFactory;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Session\SessionManager;
use Laravel\Sanctum\Http\Middleware\AuthenticateSession;
use Sentry\Laravel\Integration;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        health: '/up',
    )
    // Wherever the framework or Sanctum starts the session, ours does: a late request never brings an ended one back.
    ->withSingletons([
        StartSession::class => fn (Application $app): StartLiveSession => new StartLiveSession($app->make(SessionManager::class), fn () => $app->make(CacheFactory::class)),
    ])
    ->withMiddleware(function (Middleware $middleware): void {
        // Website requests (Sanctum stateful origins) get the session and CSRF protection.
        $middleware->statefulApi();

        // After the session has started: a session whose account was locked meanwhile ends.
        $middleware->api(append: [LogOutBlockedAccounts::class]);
        // ...and before auth:sanctum, which the framework would otherwise sort
        // ahead of it: the blocked session's request must reach it as a guest's.
        $middleware->prependToPriorityList(AuthenticatesRequests::class, LogOutBlockedAccounts::class);
        // The Google sign-in's pages turn every error into a redirect, so this
        // must wrap the session, auth and throttle middleware listed after it.
        $middleware->prependToPriorityList(EncryptCookies::class, ManagementPageErrors::class);
        // There, Sanctum's session password check is listed by hand (routes/api.php); it is in no
        // priority list, so auth:sanctum and the throttle would be sorted ahead of it.
        $middleware->prependToPriorityList(AuthenticatesRequests::class, AuthenticateSession::class);

        // The guard of every management route (the permission and a live, listed Google grant).
        $middleware->alias(['management' => EnsureManagementAccess::class]);
        // ...and before the {player} / {rank} bindings: otherwise a player without the permission got their 404.
        $middleware->prependToPriorityList(SubstituteBindings::class, EnsureManagementAccess::class);

        // An API has no login page: guests get a JSON 401, never a redirect.
        $middleware->redirectGuestsTo(fn () => null);

        // Only the client IP and the original scheme are taken from the proxy;
        // X-Forwarded-Host/Port/Prefix stay untrusted, so a client cannot change url().
        $middleware->trustProxies(headers: Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_PROTO);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Every reported exception also goes to Sentry (only with SENTRY_LARAVEL_DSN set);
        // our own ApiExceptions are HttpExceptions, which Laravel does not report.
        Integration::handles($exceptions);

        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => ApiErrorResponse::covers($request) || $request->expectsJson(),
        );

        // A wait for a lock ran out: mostly the session's (config/session.php `block`), held by another request
        // of the same browser. Still reported: a lock held this long has a cause.
        $exceptions->render(fn (LockTimeoutException $exception) => ApiErrorResponse::make('service_unavailable', 'Egy másik kérés még folyamatban van, próbáld újra pár másodperc múlva.', 503));

        // Every other API error gets its status's generic code (our own
        // exceptions in app/Exceptions bring their own).
        $exceptions->respond(ApiErrorResponse::finalize(...));
    })
    // Runs only if the server's cron calls `php artisan schedule:run` every minute.
    ->withSchedule(function (Schedule $schedule): void {
        $schedule->command('cache:prune-expired')->daily();
    })
    ->create();
