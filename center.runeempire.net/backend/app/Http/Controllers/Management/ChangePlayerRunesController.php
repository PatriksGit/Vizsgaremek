<?php

namespace App\Http\Controllers\Management;

use App\Actions\ChangeAccountRunes;
use App\Actions\FindManagementPlayerDetails;
use App\Http\Controllers\Controller;
use App\Http\Requests\ChangePlayerRunesRequest;
use App\Http\Resources\ManagementPlayerResource;
use App\Models\Account;
use Dedoc\Scramble\Attributes\PathParameter;

class ChangePlayerRunesController extends Controller
{
    /**
     * Staff credit or debit a player's runes (logged; refused on a manager's
     * account; 409 when a debit is larger than the balance). Answers the
     * player's fresh details, so `runes` is the new balance.
     */
    #[PathParameter('player', description: 'The player name, in any case.', type: 'string', infer: false)]
    public function __invoke(ChangePlayerRunesRequest $request, Account $player, ChangeAccountRunes $changeAccountRunes, FindManagementPlayerDetails $findManagementPlayerDetails): ManagementPlayerResource
    {
        /** @var Account $manager */
        $manager = $request->user();

        $changeAccountRunes->handle($manager, $request->attributes->get('manager_email'), $player, $request->string('change')->value(), $request->integer('amount'), $request->string('reason')->value());

        return new ManagementPlayerResource($player, $findManagementPlayerDetails->handle($player));
    }
}
