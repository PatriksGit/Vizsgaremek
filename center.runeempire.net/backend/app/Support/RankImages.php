<?php

namespace App\Support;

use App\Models\Rank;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

/**
 * The uploaded rank images (banner GIFs and prefix PNGs): stored under a
 * generated name on the private `rank-images` disk, served by
 * RankImageController. No file name from a client or a database string ever
 * reaches a delete except through forget(), which accepts only a generated one.
 */
final class RankImages
{
    public const string DISK = 'rank-images';

    /** A generated file name: 32 lowercase hex characters and the extension. */
    public const string FILE_PATTERN = '[a-f0-9]{32}\.(gif|png)';

    private const string URL_PREFIX = '/api/rank-images/';

    private static function disk(): Filesystem
    {
        return Storage::disk(self::DISK);
    }

    /**
     * Writes the upload byte for byte under a new random name and returns its url.
     * A write that fails throws, so a rank can never point at a missing file.
     */
    public static function store(UploadedFile $file, string $extension): string
    {
        $name = bin2hex(random_bytes(16)).'.'.$extension;

        $url = self::URL_PREFIX.$name;

        try {
            if (self::disk()->putFileAs('', $file, $name) === false) {
                throw new RuntimeException('The rank image could not be written.');
            }
        } catch (Throwable $exception) {
            // A full disk keeps the part that still fitted: without this nobody would ever delete it.
            self::forget($url);

            throw $exception;
        }

        return $url;
    }

    /**
     * The file name when the url is exactly one of ours, else null (seeded
     * paths like /ranks/caster.gif, other hosts, traversal, a query string).
     */
    public static function fileOf(?string $url): ?string
    {
        if ($url === null || preg_match('#\A'.preg_quote(self::URL_PREFIX, '#').'('.self::FILE_PATTERN.')\z#', $url, $match) !== 1) {
            return null;
        }

        return $match[1];
    }

    /**
     * Deletes the file behind the url, unless it is not ours or a rank still
     * uses it. Never throws: it runs after a commit or inside a catch.
     */
    public static function forget(?string $url): void
    {
        $file = self::fileOf($url);

        if ($file === null) {
            return;
        }

        rescue(function () use ($url, $file): void {
            $used = Rank::query()->where('gif_url', $url)->orWhere('prefix_url', $url)->exists();

            if (! $used) {
                self::disk()->delete($file);
            }
        });
    }
}
