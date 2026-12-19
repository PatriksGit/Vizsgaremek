<?php

namespace App\Http\Controllers\Management;

use App\Actions\ChangeAccountEmail;
use App\Actions\FindManagementPlayerDetails;
use App\Http\Controllers\Controller;
use App\Http\Requests\ChangePlayerEmailRequest;
use App\Http\Resources\ManagementPlayerResource;
use App\Models\Account;
use Dedoc\Scramble\Attributes\PathParameter;

class ChangePlayerEmailController extends Controller
{
    /**
     * Staff set a player's e-mail (logged; refused on a manager's account).
     * Answers the player's fresh details, so the dialog shows the change.
     */
    #[PathParameter('player', description: 'The player name, in any case.', type: 'string', infer: false)]
    public function __invoke(ChangePlayerEmailRequest $request, Account $player, ChangeAccountEmail $changeAccountEmail, FindManagementPlayerDetails $findManagementPlayerDetails): ManagementPlayerResource
    {
        /** @var Account $manager */
        $manager = $request->user();

        $changeAccountEmail->handle($manager, $request->attributes->get('manager_email'), $player, $request->validated('email'));

        return new ManagementPlayerResource($player, $findManagementPlayerDetails->handle($player));
    }
}
