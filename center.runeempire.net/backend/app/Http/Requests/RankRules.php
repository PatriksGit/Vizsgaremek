<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * The rules every rank request shares (create, edit, the image changes), so
 * the create form and the edit page can never accept different values.
 *
 * @mixin FormRequest
 */
trait RankRules
{
    /**
     * The text fields. prices is a permanent rank's one price with null days
     * (2026-12-19; multipart sends it as an empty string), or the rank's 1..4
     * durations (2026-12-04), each
     * 1..365 days, each days value once (a duplicate answers on every row
     * holding it), each at least 1 rune (owner, 2026-11-17); the client sends
     * them in its form's order, so prices.N errors land on row N, and the
     * server sorts them by days before storing. The
     * details cap keeps 4-byte characters under the text column's 65,535
     * bytes. The season's last day is between 2000 and 2037 only to catch a
     * typo: a date field lets a year like 0202 or 20266 be typed. And
     * an impossible day (2027-02-30) fails date_format, so Rank::seasonEnd
     * only ever gets a real day.
     *
     * @return array<string, list<string>>
     */
    protected function textRules(): array
    {
        $prices = $this->input('prices');
        // Null days (for good) only as the one price: beside another price every price needs its days. The key itself is
        // always needed, so a body that only forgot it never makes a permanent rank.
        $daysNeeded = is_array($prices) && count($prices) === 1 ? ['present', 'nullable'] : ['required'];

        return [
            'name' => ['required', 'string', 'max:64'],
            'details' => ['required', 'string', 'max:15000'],
            /** The rank's 1..4 durations; each days value may appear only once in the list. */
            'prices' => ['required', 'array', 'list', 'min:1', 'max:4'],
            'prices.*' => ['required', 'array:days,runes'],
            /** Unique within the list: no two options may have the same days. Null: the rank is sold for good. */
            'prices.*.days' => [...$daysNeeded, 'integer', 'min:1', 'max:365', 'distinct'],
            'prices.*.runes' => ['required', 'integer', 'min:1', 'max:1000000'],
            'color' => ['nullable', 'string', 'regex:/\A#[0-9A-Fa-f]{6}\z/'],
            'season_ends_on' => ['bail', 'nullable', 'date_format:Y-m-d', 'after_or_equal:2000-01-01', 'before:2038-01-01'],
        ];
    }

    /**
     * Stores the details with LF line breaks -- why: a browser sends a
     * multipart text field's line breaks as CRLF and a JSON one as LF, so a
     * rank made by the create form would log "Leírás" as changed on its first
     * save, and each line break would count twice against the 15,000.
     */
    protected function prepareRankText(): void
    {
        if (is_string($this->input('color'))) {
            $this->merge(['color' => strtoupper($this->input('color'))]);
        }

        if (is_string($this->input('details'))) {
            $this->merge(['details' => str_replace(["\r\n", "\r"], "\n", $this->input('details'))]);
        }
    }

    /**
     * The banner: a GIF by its content (not its name), at most 5 MB, each
     * side 64-2048 px. It is stored byte for byte, so its frames stay.
     *
     * @return list<string>
     */
    protected function gifRules(): array
    {
        return ['bail', 'file', 'mimetypes:image/gif', 'max:5120', 'dimensions:min_width=64,min_height=64,max_width=2048,max_height=2048'];
    }

    /**
     * The in-game prefix image: a PNG by its content, at most 64 KiB, each
     * side 1-256 px (the browser trims it to its drawing before the upload).
     *
     * @return list<string>
     */
    protected function prefixRules(): array
    {
        return ['bail', 'file', 'mimetypes:image/png', 'max:64', 'dimensions:min_width=1,min_height=1,max_width=256,max_height=256'];
    }
}
