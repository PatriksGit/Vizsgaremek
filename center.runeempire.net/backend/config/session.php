<?php

/*
 * Only the overrides; Laravel merges the rest from its own config/session.php
 * (lifetime, secure cookie, etc. come from the SESSION_* lines in .env).
 */
return [

    /*
     * Sessions live in Redis and expire on their own after the lifetime of
     * inactivity. There is no sessions table, so the framework's "database"
     * default would fail. An empty line would be no driver at all (every
     * request a 500): fall back.
     */
    'driver' => env('SESSION_DRIVER') ?: 'redis',

    /*
     * Minutes of inactivity before the login expires. (int) turns an empty
     * value or a typo into 0, and a lifetime of 0 stores no session at all
     * (nobody stays logged in, every form answers 419): fall back to 120.
     */
    'lifetime' => max(1, (int) env('SESSION_LIFETIME', 120) ?: 120),

    /*
     * One request of a session at a time (a lock, see block_store): without
     * it a request still running at the logout saved the session it had loaded
     * back, and the old cookie stayed logged in.
     */
    'block' => true,

    /*
     * That lock sits next to the sessions, in Redis: in the cache store (the
     * Center database) a Center outage would also stop every request that
     * needs only the session, /api/auth/me first. Without Redis sessions
     * (SESSION_DRIVER=file) it stays in the cache store.
     */
    'block_store' => (env('SESSION_DRIVER') ?: 'redis') === 'redis' ? 'redis' : null,

    /*
     * The session cookie's name (owner, 2026-11-30: a simple one). Laravel's
     * default comes from APP_NAME, which Str::snake turned into
     * rune_empire_center_session; the privacy notice's cookie list names this one.
     * An empty value would set a nameless cookie: fall back.
     */
    'cookie' => env('SESSION_COOKIE') ?: 'runecenter',

    /*
     * Empty is automatic, like a missing line (Secure whenever the request
     * came over HTTPS): '' would otherwise read as false.
     */
    'secure' => env('SESSION_SECURE_COOKIE') ?: null,

];
