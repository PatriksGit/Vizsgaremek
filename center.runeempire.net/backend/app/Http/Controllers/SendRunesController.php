<?php

namespace App\Http\Controllers;

use App\Actions\SendRunes;
use App\Exceptions\Players\PlayerNotFound;
use App\Http\Requests\SendRunesRequest;
use App\Models\Account;
use Illuminate\Http\JsonResponse;

class SendRunesController extends Controller
{
    /**
     * Send runes from the logged-in player to another registered player, who
     * gets them at once, online or not. The same `transfer_id` sent again
     * answers the same transfer.
     */
    public function __invoke(SendRunesRequest $request, SendRunes $sendRunes): JsonResponse
    {
        /** @var Account $sender */
        $sender = $request->user();
        $recipient = Account::query()->where('username', Account::usernameFor($request->string('recipient')->value()))->first()
            ?? throw new PlayerNotFound;
        $amount = $request->integer('amount');

        $sendRunes->handle($sender, $recipient, $amount, $request->transferId());

        return response()->json(['data' => ['recipient' => $recipient->display_name, 'amount' => $amount]], 201);
    }
}
