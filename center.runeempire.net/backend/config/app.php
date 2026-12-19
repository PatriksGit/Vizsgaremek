<?php

/*
 * Only the overrides; Laravel merges the rest from its own config/app.php.
 */
return [

    /*
     * Players get Hungarian messages (lang/hu); English stays the fallback
     * for any line lang/hu does not have.
     */
    'locale' => env('APP_LOCALE', 'hu'),

    /*
     * Only true (or 1, on, yes) turns debug on: the framework's (bool) reads
     * any other text (no, off, a typo of false) as true, and every visitor
     * would see the SQL and the stack trace of an error.
     */
    'debug' => filter_var(env('APP_DEBUG', false), FILTER_VALIDATE_BOOL),

];
