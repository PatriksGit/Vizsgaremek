<?php

namespace App\Http\Controllers;

use App\Exceptions\Discord\WidgetUnavailable;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class DiscordWidgetController extends Controller
{
    /**
     * How long one answer from Discord is reused.
     */
    private const int CACHE_SECONDS = 60;

    /**
     * How long a failed fetch is remembered: long enough that an outage is not
     * hammered, short enough that the card's retry button soon gets a new try.
     */
    private const int FAILURE_CACHE_SECONDS = 15;

    /**
     * Who is on the RuneEmpire Discord: the server's public widget, cut down
     * to what the overview shows.
     *
     * The browser never talks to Discord itself, and Discord is asked at most
     * once a minute (while it fails: every 15 seconds) however many players
     * have the page open.
     */
    public function __invoke(): JsonResponse
    {
        $guildId = (string) config('discord.guild_id');
        $key = "discord-widget:{$guildId}";

        // A failure is cached as false, which (unlike null) counts as a hit.
        $widget = Cache::get($key);

        if ($widget === null) {
            $widget = Cache::get($key.':last', false);

            // add() lets one visitor through. Whoever comes while Discord has not answered it yet (up to 5 s)
            // gets the last good answer instead of waiting for Discord too.
            if (Cache::add($key, $widget, self::FAILURE_CACHE_SECONDS)) {
                $widget = $this->fetch($guildId) ?? false;
                Cache::put($key, $widget, $widget === false ? self::FAILURE_CACHE_SECONDS : self::CACHE_SECONDS);

                if ($widget !== false) {
                    Cache::put($key.':last', $widget, now()->addDay());
                }
            }
        }

        if ($widget === false) {
            throw new WidgetUnavailable;
        }

        return response()->json(['data' => $widget]);
    }

    /**
     * The widget's online count, invite, channels and members, or null when
     * the ID is missing or Discord does not answer with it.
     *
     * @return array{
     *     presence_count: int,
     *     instant_invite: string|null,
     *     channels: list<array{id: string, name: string}>,
     *     members: list<array{username: string, avatar_url: string|null, status: string, channel_id: string|null}>,
     * }|null
     */
    private function fetch(string $guildId): ?array
    {
        // Discord IDs are digits only; anything else never reaches the URL.
        if (! ctype_digit($guildId)) {
            return null;
        }

        try {
            $response = Http::acceptJson()->timeout(5)->get("https://discord.com/api/guilds/{$guildId}/widget.json");
        } catch (HttpClientException) { // no answer, or one that broke off
            return null;
        }

        if ($response->failed() || ! is_array($response->json())) {
            return null;
        }

        $invite = $response->json('instant_invite');

        return [
            'presence_count' => (int) $response->json('presence_count', 0),
            'instant_invite' => is_string($invite) ? $invite : null,
            'channels' => collect($response->json('channels', []))
                ->filter(fn ($channel) => is_array($channel))
                ->map(fn (array $channel) => [
                    'id' => self::text(data_get($channel, 'id')),
                    'name' => self::text(data_get($channel, 'name')),
                ])
                ->values()
                ->all(),
            'members' => collect($response->json('members', []))
                ->filter(fn ($member) => is_array($member))
                ->map(fn (array $member) => [
                    'username' => self::text(data_get($member, 'username')),
                    'avatar_url' => is_string($avatar = data_get($member, 'avatar_url')) ? $avatar : null,
                    'status' => self::text(data_get($member, 'status', 'online'), 'online'),
                    'channel_id' => is_scalar($channelId = data_get($member, 'channel_id')) ? (string) $channelId : null,
                ])
                ->values()
                ->all(),
        ];
    }

    /**
     * A field Discord should send as text: a number is kept as text, anything
     * else (an object, a list) is the fallback instead of a PHP warning.
     */
    private static function text(mixed $value, string $fallback = ''): string
    {
        return is_scalar($value) ? (string) $value : $fallback;
    }
}
