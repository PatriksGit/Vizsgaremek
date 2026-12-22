<?php

namespace App\Support;

/** Typed text for a LIKE search: its own \, % and _ are plain characters, not wildcards. */
class LikePattern
{
    public static function escape(string $text): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $text);
    }
}
