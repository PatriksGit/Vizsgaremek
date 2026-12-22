<?php

namespace App\Actions;

use App\Exceptions\Management\ProtectedAccount;
use App\Exceptions\TwoFactor\TwoFactorNotEnabled;
use App\Models\Account;
use App\Models\ManagementAction;

/**
 * Staff switch a player's 2FA off (owner, 2026-11-26: a lost phone, since
 * there are no backup codes), logged. RuneAuth reads the flag at login, so
 * it counts from the player's next game login; only the player can switch
 * it on again (the QR code).
 */
class DisableAccountTwoFactor
{
    public function __construct(private readonly RunManagementAction $runManagementAction) {}

    /**
     * @throws ProtectedAccount
     * @throws TwoFactorNotEnabled
     */
    public function handle(Account $manager, string $managerEmail, Account $target): void
    {
        $this->runManagementAction->handle($manager, $managerEmail, $target, ManagementAction::TWO_FACTOR_DISABLED, null, null, function () use ($target): void {
            // Read again right before the write: another manager (or the player) may have switched it off since this
            // request read the account, and the log must not name a change that did not happen.
            if (! $target->refresh()->twofa_enabled) {
                throw new TwoFactorNotEnabled;
            }

            $target->forceFill(['twofa_enabled' => false, 'twofa_secret' => null])->save();
        });
    }
}
