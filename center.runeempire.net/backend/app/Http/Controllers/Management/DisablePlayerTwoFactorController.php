<?php

namespace App\Http\Controllers\Management;

use App\Actions\DisableAccountTwoFactor;
use App\Actions\FindManagementPlayerDetails;
use App\Http\Controllers\Controller;
use App\Http\Resources\ManagementPlayerResource;
use App\Models\Account;
use Dedoc\Scramble\Attributes\PathParameter;
use Illuminate\Http\Request;

class DisablePlayerTwoFactorController extends Controller
{
    /**
     * Staff switch a player's 2FA off (logged; refused on a manager's
     * account). Answers the player's fresh details.
     */
    #[PathParameter('player', description: 'The player name, in any case.', type: 'string', infer: false)]
    public function __invoke(Request $request, Account $player, DisableAccountTwoFactor $disableAccountTwoFactor, FindManagementPlayerDetails $findManagementPlayerDetails): ManagementPlayerResource
    {
        /** @var Account $manager */
        $manager = $request->user();

        $disableAccountTwoFactor->handle($manager, $request->attributes->get('manager_email'), $player);

        return new ManagementPlayerResource($player, $findManagementPlayerDetails->handle($player));
    }
}
