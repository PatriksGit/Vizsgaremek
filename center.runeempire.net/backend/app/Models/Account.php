<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\AccountFactory;
use Illuminate\Auth\Authenticatable;
use Illuminate\Contracts\Auth\Authenticatable as AuthenticatableContract;
use Illuminate\Database\Eloquent\Attributes\Connection;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\Hash;

/**
 * A player account in the Auth database's accounts table (global connection).
 *
 * The table is shared with the game's auth plugin and changed by hand,
 * never by a migration: created_at is filled by the database and there is no
 * updated_at column. Only the columns the website uses are listed; locked
 * comes from RuneAuth's account_locks table (the lock relation).
 *
 * @property int $id
 * @property string $uuid
 * @property string $username
 * @property string $display_name
 * @property string $password_hash
 * @property string|null $email
 * @property bool $twofa_enabled
 * @property string|null $twofa_secret the RuneAuth contract form (App\Support\TwoFactorSecret)
 * @property string|null $last_ip written by RuneAuth on every game login; null before the first join
 * @property string|null $registered_ip written by RuneAuth on the first join
 * @property bool $active online in game: RuneAuth sets it on join and clears it on leave
 * @property-read CarbonImmutable|null $last_login_at
 * @property-read bool $locked
 * @property-read AccountLock|null $lock
 * @property-read CarbonImmutable|null $created_at
 */
#[Connection('global')]
#[Table('accounts')]
#[WithoutTimestamps]
#[Fillable(['uuid', 'username', 'display_name', 'password_hash', 'email'])]
#[Hidden(['password_hash', 'twofa_secret'])]
class Account extends Model implements AuthenticatableContract
{
    /** @use HasFactory<AccountFactory> */
    use Authenticatable, HasFactory;

    /**
     * Minecraft name rules: 3-16 ASCII letters, digits or underscores.
     */
    public const NAME_PATTERN = '/\A[A-Za-z0-9_]{3,16}\z/';

    /**
     * ASCII-only address with a dotted domain, for every request that takes
     * an email. ASCII keeps lowercasing an exact match under MySQL's accent-
     * insensitive collations (otherwise "pátrik@…" would find "patrik@…" and
     * count as a different address in rate limits), and rules out addresses
     * that would only bounce (localhost, IP literals, spaces). No quoted local
     * part or comment: "v\ictim"@… reaches victim@…'s inbox (RFC 5321 4.1.2),
     * so one inbox would have many spellings, each with its own mail cap.
     */
    public const EMAIL_PATTERN = '/\A[A-Za-z0-9.!#$%&\'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+\z/';

    /**
     * The rules of every request field that takes an email (with App\Http\Requests\NormalizesEmail);
     * bail keeps a malformed address away from the database.
     */
    public const EMAIL_RULES = ['bail', 'required', 'string', 'max:255', 'regex:'.self::EMAIL_PATTERN, 'email'];

    /**
     * Cap on a typed password before it is checked against a hash, so oversized
     * input never reaches argon2 (well above the 64-unit policy maximum).
     */
    public const PASSWORD_INPUT_MAX_LENGTH = 128;

    /**
     * The lowercase name accounts are looked up by (the website and the game's auth plugin).
     */
    public static function usernameFor(string $displayName): string
    {
        return strtolower($displayName);
    }

    /**
     * Emails are stored and compared trimmed and lowercased, so one address
     * cannot back two accounts through different casing.
     */
    public static function normalizeEmail(string $email): string
    {
        return mb_strtolower(trim($email));
    }

    /**
     * The UUID an offline-mode Minecraft server assigns to this name
     * (Java's UUID.nameUUIDFromBytes("OfflinePlayer:" + name)). Case-sensitive.
     */
    public static function offlineUuid(string $displayName): string
    {
        $hash = md5('OfflinePlayer:'.$displayName, true);
        $hash[6] = chr(ord($hash[6]) & 0x0F | 0x30);
        $hash[8] = chr(ord($hash[8]) & 0x3F | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($hash), 4));
    }

    /**
     * Whether the account may be used on the website: not locked by staff.
     * (2FA accounts may: the login asks for their code, LoginController.)
     */
    public function canUseWebsite(): bool
    {
        return ! $this->locked;
    }

    /**
     * The staff lock on this account, if any (RuneAuth's account_locks row).
     *
     * @return HasOne<AccountLock, $this>
     */
    public function lock(): HasOne
    {
        return $this->hasOne(AccountLock::class, 'uuid', 'uuid');
    }

    /**
     * Set a new password, only while the password and the e-mail are the ones this model was loaded with: false when
     * either changed meanwhile (a reset, another session or staff was faster), and then nothing is written.
     *
     * Hashed here, not by the cast, which keeps anything that looks like a hash: a password shaped like one would
     * be stored verbatim. The model carries the new hash too, since Sanctum copies it into the session.
     */
    public function replacePassword(string $password): bool
    {
        $hash = Hash::make($password);
        $current = self::query()->whereKey($this->id)
            ->where('email', $this->email)
            ->where('password_hash', $this->password_hash);

        if ($current->update(['password_hash' => $hash]) === 0) {
            return false;
        }

        $this->setRawAttributes(['password_hash' => $hash] + $this->getAttributes(), sync: true);

        return true;
    }

    /**
     * The password lives in the password_hash column.
     */
    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    /**
     * The accounts table has no remember token column, and "remember me" is not offered.
     */
    public function getRememberTokenName(): string
    {
        return '';
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'password_hash' => 'hashed',
            'twofa_enabled' => 'boolean',
            'active' => 'boolean',
        ];
    }

    /**
     * Whether staff locked the account: a lock is a row in account_locks,
     * not a column of accounts. Loaded once per model, on first use.
     *
     * @return Attribute<bool, never>
     */
    protected function locked(): Attribute
    {
        return Attribute::get(fn (): bool => $this->lock !== null);
    }

    /**
     * When the account was created, in UTC. MySQL fills created_at from its
     * own clock, which runs on the server's local time (the global
     * connection's clock_timezone), unlike the UTC times RuneAuth writes
     * itself (last_login_at); read as UTC, an evening registration would show
     * the next day.
     *
     * @return Attribute<?CarbonImmutable, never>
     */
    protected function createdAt(): Attribute
    {
        return Attribute::get(fn (?string $value): ?CarbonImmutable => $value === null
            ? null
            : CarbonImmutable::parse($value, config('database.connections.global.clock_timezone'))->utc());
    }

    /**
     * The last game login, which RuneAuth writes in UTC itself.
     *
     * @return Attribute<?CarbonImmutable, never>
     */
    protected function lastLoginAt(): Attribute
    {
        return Attribute::get(fn (?string $value): ?CarbonImmutable => $value === null ? null : CarbonImmutable::parse($value, 'UTC'));
    }
}
