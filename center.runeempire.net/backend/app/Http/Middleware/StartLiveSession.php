<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;

/**
 * Laravel's StartSession, except that a read (GET) whose session is already gone sets no cookies. A login, a
 * logout and a password change give the browser a new session and delete the old one; a request the same
 * browser sent just before that answer runs after it (config/session.php `block`), still with the old cookie.
 * Its answer would put the old, now empty session back into the browser: the player would be logged out.
 * Only reads: what runs by itself in another window is one, while a login or a registration sent with a
 * dead cookie (Redis was restarted) keeps its next step in this very session.
 */
class StartLiveSession extends StartSession
{
    protected function handleStatefulRequest(Request $request, $session, Closure $next)
    {
        $id = $session->getId();
        $gone = $request->cookies->get($session->getName()) === $id && $session->getHandler()->read($id) === '';

        $response = parent::handleStatefulRequest($request, $session, $next);

        // The CSRF cookie's route is how a browser with a dead cookie starts over; a new id is a new session.
        if ($gone && $request->isMethodSafe() && $session->getId() === $id && ! $request->routeIs('sanctum.csrf-cookie')) {
            $session->getHandler()->destroy($id);
            $response->headers->removeCookie($session->getName(), config('session.path'), config('session.domain'));
            $response->headers->removeCookie('XSRF-TOKEN', config('session.path'), config('session.domain'));
        }

        return $response;
    }

    /**
     * The framework keeps every GET's whole address in the session, for redirects back that an API never makes: a
     * long one made a guest's session 20-40 times bigger, for two hours, in the Redis the game uses too.
     */
    protected function storeCurrentUrl(Request $request, $session): void {}
}
