<?php

namespace App\Http\Controllers;

use App\Actions\FindRuneLog;
use App\Exceptions\Runes\RunesUnavailable;
use App\Models\Account;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\Cursor;
use Illuminate\Pagination\CursorPaginator;
use Illuminate\Validation\ValidationException;

class MyRuneLogController extends Controller
{
    /**
     * The logged-in player's own rune history (FindRuneLog), newest first, a
     * page at a time: `meta.next_cursor` asks for the next one, null at the end.
     */
    public function __invoke(Request $request, FindRuneLog $findRuneLog): JsonResponse
    {
        /** @var Account $account */
        $account = $request->user();
        $cursor = CursorPaginator::resolveCurrentCursor();
        if ($cursor instanceof Cursor && ! self::isOurs($cursor)) {
            throw ValidationException::withMessages(['cursor' => 'A lapozás hivatkozása érvénytelen.']);
        }

        try {
            $log = $findRuneLog->handle($account, $cursor instanceof Cursor ? $cursor : null);
        } catch (QueryException $exception) {
            report($exception);

            throw new RunesUnavailable($exception);
        }

        return response()->json(['data' => $log['data'], 'meta' => ['next_cursor' => $log['next_cursor']]]);
    }

    /** An edited cursor without these two would make the paginator or MySQL throw (a 500). */
    private static function isOurs(Cursor $cursor): bool
    {
        $values = $cursor->toArray();

        return is_string($values['id'] ?? null)
            && is_string($values['created_at'] ?? null)
            && preg_match('/\A\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?\z/', $values['created_at']) === 1;
    }
}
