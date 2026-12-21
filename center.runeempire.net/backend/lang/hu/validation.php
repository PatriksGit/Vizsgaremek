<?php

/*
 * Hungarian validation messages, only for the rules this application uses;
 * anything missing falls back to Laravel's English line. :Attribute is the
 * attribute name below with its first letter capitalized.
 */
return [

    'accepted' => ':Attribute elfogadása kötelező.',
    'array' => ':Attribute formátuma érvénytelen.',
    'confirmed' => 'A két :attribute nem egyezik.',
    'date_format' => ':Attribute formátuma érvénytelen.',
    'email' => ':Attribute érvénytelen.',
    'file' => ':Attribute fájl legyen.',
    'in' => ':Attribute értéke érvénytelen.',
    'integer' => ':Attribute egész szám legyen.',
    'list' => ':Attribute formátuma érvénytelen.',
    'max' => [
        'numeric' => ':Attribute legfeljebb :max lehet.',
        'string' => ':Attribute legfeljebb :max karakter lehet.',
    ],
    'min' => [
        'numeric' => ':Attribute legalább :min legyen.',
        'string' => ':Attribute legalább :min karakter legyen.',
    ],
    'not_regex' => ':Attribute formátuma érvénytelen.',
    // App\Rules\PlayablePassword: printable ASCII plus the Hungarian accented letters.
    'password_characters' => ':Attribute csak magyar vagy angol betűket, számokat és alap jeleket (pl. ! @ # _ -) tartalmazhat, szóközt nem.',
    'present' => ':Attribute megadása kötelező.',
    'regex' => ':Attribute formátuma érvénytelen.',
    'required' => ':Attribute megadása kötelező.',
    'string' => ':Attribute csak szöveg lehet.',
    'unique' => ':Attribute már foglalt.',
    'uuid' => ':Attribute érvénytelen.',
    // A file over upload_max_filesize never reaches the size rule: PHP drops it on the way in.
    'uploaded' => ':Attribute feltöltése nem sikerült, valószínűleg túl nagy a fájl.',

    /*
     * Messages a generic line would phrase awkwardly.
     */
    'custom' => [
        'display_name' => [
            'unique' => 'Ezt a játékosnevet már regisztrálták.',
        ],
        'username' => [
            'unique' => 'Ezt a játékosnevet már regisztrálták.',
        ],
        'email' => [
            'unique' => 'Ez az e-mail-cím már használatban van.',
        ],
        'terms' => [
            'accepted' => 'El kell fogadnod az ÁSZF-et.',
        ],
        'age_confirmed' => [
            'accepted' => '16 év alatt szülői hozzájárulás kell.',
        ],
        // The rank editor (Rangok). The frontend repeats the gif and prefix type and size texts.
        'group' => [
            'regex' => 'A csoport neve csak kisbetűt, számot és _ + . - jelet tartalmazhat, legfeljebb 64 karaktert.',
            'not_regex' => 'A csoport neve nem állhat csak pontokból.',
            'unique' => 'Ezt a csoportot már árulja egy rang.',
        ],
        'gif' => [
            'mimetypes' => 'A banner csak GIF fájl lehet.',
            'max' => 'A GIF legfeljebb 5 MB lehet.',
            'dimensions' => 'A GIF oldalai 64 és 2048 képpont közöttiek lehetnek.',
        ],
        'prefix' => [
            'mimetypes' => 'A prefix kép csak PNG fájl lehet.',
            'max' => 'A prefix kép legfeljebb 64 KB lehet.',
            'dimensions' => 'A prefix kép oldalai 1 és 256 képpont közöttiek lehetnek.',
        ],
        'color' => [
            'regex' => 'A szín #RRGGBB formátumú legyen.',
        ],
        // An empty list fails `required` before `min` is reached, so both say the same.
        'prices' => [
            'required' => 'Legalább egy időtartam kell.',
            'min' => 'Legalább egy időtartam kell.',
            'max' => 'Legfeljebb 4 időtartam adható meg.',
        ],
        'prices.*.days' => [
            'distinct' => 'Ez az időtartam már szerepel.',
        ],
        'season_ends_on' => [
            'before' => 'A szezon vége legkésőbb 2037.12.31. lehet.',
            'after_or_equal' => 'A szezon vége legkorábban 2000.01.01. lehet.',
        ],
        // A staff rune change (Management player page).
        'change' => [
            'required' => 'Válaszd ki, hogy jóváírás vagy levonás.',
            'in' => 'Válaszd ki, hogy jóváírás vagy levonás.',
        ],
        'reason' => [
            'required' => 'Írd be az indokot.',
            'max' => 'Az indok legfeljebb 200 karakter lehet.',
        ],
    ],

    'attributes' => [
        '2fa' => '2FA',
        'age_confirmed' => 'életkor',
        'allapot' => 'állapot',
        'amount' => 'összeg',
        'change' => 'művelet',
        'code' => 'kód',
        'color' => 'szín',
        'current_password' => 'jelenlegi jelszó',
        'days' => 'nap',
        'details' => 'leírás',
        'display_name' => 'játékosnév',
        'email' => 'e-mail-cím',
        'gif' => 'GIF',
        'group' => 'csoport',
        'kind' => 'művelet',
        'name' => 'név',
        'password' => 'jelszó',
        'player' => 'játékosnév',
        'prefix' => 'prefix kép',
        'price' => 'ár',
        'prices' => 'időtartamok',
        'prices.*' => 'időtartam',
        'prices.*.days' => 'nap',
        'prices.*.runes' => 'ár',
        'purchase_id' => 'vásárlás azonosítója',
        'q' => 'keresett szöveg',
        'reason' => 'indok',
        'recipient' => 'címzett',
        'season_ends_on' => 'szezon vége',
        'terms' => 'ÁSZF',
        'transfer_id' => 'átutalás azonosítója',
        'username' => 'játékosnév',
        'two_factor_code' => 'hitelesítő kód',
    ],

];
