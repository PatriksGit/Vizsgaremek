<?php

namespace App\Http\Resources;

use App\Models\Account;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An account's private details for the staff player page: never sent outside
 * the management routes. `protected` says whether the staff actions are
 * refused on it (a manager's account, see RunManagementAction); `online` is
 * the account's active flag; the rest (rank, shop rank, runes, punishments,
 * accounts on the same IP) comes from FindManagementPlayerDetails: a plugin
 * part that could not be read is null and named in `unavailable`.
 *
 * @mixin Account
 */
class ManagementPlayerResource extends JsonResource
{
    /**
     * @param  array{protected: bool, rank: array<string, mixed>|null, shop_rank: array<string, mixed>|null, runes: int|null, punishments: list<array<string, mixed>>|null, same_ip_accounts: list<array{name: string}>, unavailable: list<string>}  $details  FindManagementPlayerDetails::handle()
     */
    public function __construct(Account $resource, private readonly array $details)
    {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'name' => $this->display_name,
            'uuid' => $this->uuid,
            'email' => $this->email,
            'registered_at' => $this->created_at?->toIso8601ZuluString(),
            'registered_ip' => $this->registered_ip,
            'last_login_at' => $this->last_login_at?->toIso8601ZuluString(),
            'last_ip' => $this->last_ip,
            'two_factor_enabled' => $this->twofa_enabled,
            'locked' => $this->locked,
            'lock' => $this->lock === null ? null : [
                'reason' => $this->lock->reason,
                'locked_by' => $this->lock->locked_by,
                'locked_at' => $this->lock->locked_at->toIso8601ZuluString(),
            ],
            'protected' => $this->details['protected'],
            'online' => $this->active,
            'rank' => $this->details['rank'],
            'shop_rank' => $this->details['shop_rank'],
            'runes' => $this->details['runes'],
            'punishments' => $this->details['punishments'],
            'same_ip_accounts' => $this->details['same_ip_accounts'],
            'unavailable' => $this->details['unavailable'],
        ];
    }
}
