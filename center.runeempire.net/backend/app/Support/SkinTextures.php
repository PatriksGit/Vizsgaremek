<?php

namespace App\Support;

use Illuminate\Cache\Limiters\LimiterTimeoutException;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class SkinTextures
{
    /**
     * How long a failed download is remembered: a page of heads during a
     * Mojang outage then waits for one timeout, not one per head.
     */
    private const int FAILURE_CACHE_SECONDS = 60;

    /**
     * A skin file is a small PNG; anything bigger is not one.
     */
    private const int MAX_BYTES = 64 * 1024;

    /**
     * How many requests may wait for Mojang at once: a browser asks for a whole page of heads together, and in an
     * outage each would hold a PHP worker for 5 seconds. The rest get no image now (the website draws Steve). Half of
     * the server's 16 workers.
     */
    private const int DOWNLOADS_AT_ONCE = 8;

    /**
     * Set while textures.minecraft.net could not be reached.
     */
    private const string OUTAGE_KEY = 'skin-textures-unreachable';

    /**
     * The PNG of a Mojang skin texture, or null when it cannot be had now.
     *
     * A texture never changes under its hash, so each is downloaded once and
     * kept. It is stored base64-encoded: the server's cache is a database
     * table with a text column, which raw image bytes would not survive.
     */
    public function png(string $hash): ?string
    {
        $key = "skin-texture:{$hash}";
        $cached = Cache::get($key);

        if ($cached === null) {
            try {
                $png = Cache::funnel('skin-texture-downloads')
                    ->limit(self::DOWNLOADS_AT_ONCE)
                    ->releaseAfter(10)
                    ->block(0)
                    // Mojang unreachable a moment ago: no new wait for this head either.
                    ->then(fn (): string|false|null => Cache::has(self::OUTAGE_KEY) ? false : $this->download($hash));
            } catch (LimiterTimeoutException) {
                return null;
            }

            if ($png === false) {
                return null;
            }

            if ($png === null) {
                Cache::put($key, false, self::FAILURE_CACHE_SECONDS);

                return null;
            }

            Cache::forever($key, base64_encode($png));

            return $png;
        }

        return is_string($cached) ? (string) base64_decode($cached, true) : null;
    }

    private function download(string $hash): ?string
    {
        try {
            $response = Http::timeout(5)->get("https://textures.minecraft.net/texture/{$hash}");
        } catch (HttpClientException) {
            // No answer, or one that broke off: remembered for every texture, not only this one.
            Cache::put(self::OUTAGE_KEY, true, self::FAILURE_CACHE_SECONDS);

            return null;
        }

        $body = $response->body();

        return $response->successful() && strlen($body) <= self::MAX_BYTES && self::isSkinImage($body) ? $body : null;
    }

    /**
     * Whether the bytes are a PNG of a skin's size: 64x64, or 64x32 for the
     * skins made before Minecraft 1.8. Read from the PNG header, no image library needed.
     */
    private static function isSkinImage(string $bytes): bool
    {
        if (strlen($bytes) < 24 || ! str_starts_with($bytes, "\x89PNG\r\n\x1a\n") || substr($bytes, 12, 4) !== 'IHDR') {
            return false;
        }

        /** @var array{width: int, height: int} $size */
        $size = unpack('Nwidth/Nheight', substr($bytes, 16, 8));

        return $size['width'] === 64 && in_array($size['height'], [64, 32], true);
    }
}
