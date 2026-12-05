<?php

namespace App\Http\Resources;

use App\Models\Account;
use App\Support\MaskedEmail;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One row of the staff players table. The e-mail is ALWAYS masked here: the
 * full address is only on the player page (ManagementPlayerResource). The
 * rank tag is handed in with the row, read for the whole page at once.
 * online is the account's active flag (RuneAuth sets it on join and clears
 * it on leave).
 *
 * @mixin Account
 */
class ManagementPlayerRowResource extends JsonResource
{
    /**
     * @param  array{group: string, name: string, color: string|null}|null  $rank  null while LuckPerms cannot be read
     */
    public function __construct(Account $resource, private readonly ?array $rank)
    {
        parent::__construct($resource);
    }

    /**
     * @return array{name: string, email: string|null, rank: array{group: string, name: string, color: string|null}|null, two_factor_enabled: bool, locked: bool, online: bool, last_login_at: string|null, registered_at: string|null}
     */
    public function toArray(Request $request): array
    {
        return [
            'name' => $this->display_name,
            'email' => MaskedEmail::of($this->email),
            /** @var array{group: string, name: string, color: string|null}|null */
            'rank' => $this->rank,
            'two_factor_enabled' => $this->twofa_enabled,
            'locked' => $this->locked,
            // In game right now (RuneAuth's active flag), like the player page's `online`.
            'online' => $this->active,
            'last_login_at' => $this->last_login_at?->toIso8601ZuluString(),
            'registered_at' => $this->created_at?->toIso8601ZuluString(),
        ];
    }
}
