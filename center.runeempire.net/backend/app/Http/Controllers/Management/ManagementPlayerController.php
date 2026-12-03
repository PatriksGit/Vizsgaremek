<?php

namespace App\Http\Controllers\Management;

use App\Actions\FindManagementPlayerDetails;
use App\Http\Controllers\Controller;
use App\Http\Resources\ManagementPlayerResource;
use App\Models\Account;
use Dedoc\Scramble\Attributes\PathParameter;

class ManagementPlayerController extends Controller
{
    /**
     * An account's private details for the staff dialog: e-mail, both IPs,
     * registration and last login, 2FA, lock, whether it is protected and
     * online, its rank, shop rank, runes, punishments and the accounts on its
     * IPs (FindManagementPlayerDetails).
     */
    #[PathParameter('player', description: 'The player name, in any case.', type: 'string', infer: false)]
    public function __invoke(Account $player, FindManagementPlayerDetails $findManagementPlayerDetails): ManagementPlayerResource
    {
        return new ManagementPlayerResource($player, $findManagementPlayerDetails->handle($player));
    }
}
