# A rangárak migrációjának ellenőrzése (2026-12-04)

Migráció: `center.runeempire.net/backend/database/migrations/2026_12_04_000000_create_rank_prices_table.php`.
A `ranks` tábla rögzített `price_30` / `price_90` oszlopai helyett minden rang árai a `rank_prices` táblába kerülnek
(rangonként 1–4 időtartam). Az ellenőrzés a helyi Center adatbázison futott (MySQL 9.7, mysql-web), kézzel, mert a
tesztekben nem futhat táblamódosítás (a tesztadatbázis egyetlen `migrate:fresh`-sel készül, régi oszlopok nélkül).

## 1. Előtte (`ranks`)

| id | csoport | price_30 | price_90 |
|---|---|---|---|
| 2 | dragon | 3000 | 7800 |
| 7 | caster | 1000 | 2600 |
| 8 | archmage | 1500 | 3900 |
| 9 | sage | 2000 | 5200 |
| 10 | rune | 2500 | 6500 |

## 2. `php artisan migrate` után (`rank_prices`)

| rank_id | csoport | days | runes |
|---|---|---|---|
| 2 | dragon | 30 | 3000 |
| 2 | dragon | 90 | 7800 |
| 7 | caster | 30 | 1000 |
| 7 | caster | 90 | 2600 |
| 8 | archmage | 30 | 1500 |
| 8 | archmage | 90 | 3900 |
| 9 | sage | 30 | 2000 |
| 9 | sage | 90 | 5200 |
| 10 | rune | 30 | 2500 |
| 10 | rune | 90 | 6500 |

A `ranks` táblában már nincs `price_30` és `price_90` oszlop. Eredmény: rangonként két sor, egyezik az 1. táblával. ✅

## 3. `php artisan migrate:rollback --step=1` után

A `price_30` / `price_90` oszlopok visszakerültek, értékeik pontosan egyeznek az 1. táblával; a `rank_prices` tábla
megszűnt. ✅

## 4. Újra `php artisan migrate`

Ismét 10 sor, ugyanazok az értékek, mint a 2. táblában. A `GET /api/ranks` minden rangnál ugyanazt a
`prices: [{days: 30, ...}, {days: 90, ...}]` listát adja, mint a migráció előtt. ✅
