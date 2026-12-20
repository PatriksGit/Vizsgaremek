import { LEGAL_PATH, site } from '@/config/site'

/**
 * The legal texts (Markdown): the one source of the /jogi page and of the popups in the registration form.
 * Only what the site really does may stand here: when the code stores or sends something new, change it here too.
 * Who runs the site comes from config/site.ts `operator`; what is not known yet shows as [kitöltendő].
 */
const { operator } = site

/** What the owner or a lawyer still has to fill in stays visible in the text. */
const or = (value: string | null, what = 'kitöltendő') => value ?? `[${what}]`

/** The day the terms and the privacy notice come into force, "2027. január 1."; set it with every change. */
const validFrom: string | null = null

const contact = `${or(site.contactEmail, 'kitöltendő: e-mail-cím')}, vagy a Discord-szerverünk: dc.runeempire.net`

const terms = `
**Hatályos:** ${or(validFrom)}

Ezek a feltételek a RuneCenter weboldalra (center.runeempire.net) és a RuneEmpire-fiókodra vonatkoznak, amelyet a weboldalon és a játékban is használsz. A weboldal üzemeltetőjének adatait az Impresszumban találod. A regisztrációval elfogadod ezeket a feltételeket.

## 1. Mire való a RuneCenter?
A RuneCenter a RuneEmpire Minecraft-szerver weboldala. Itt regisztrálsz, itt kezeled a fiókod, és itt látod a statisztikáidat, a rangokat és a többi játékost. Ugyanaz a fiók működik a weboldalon és a játékban is.

## 2. Regisztráció
- Regisztrálni e-mail-címmel lehet, amelyet a levélben kapott kóddal igazolsz. Egy e-mail-címhez egy fiók tartozhat.
- Ha még nem múltál el 16 éves, a regisztrációhoz a szülőd vagy a gyámod hozzájárulása kell.
- Olyan e-mail-címet adj meg, amely a tiéd, és amelyet használsz: ide küldjük a kódot, ha elfelejted a jelszavad.

## 3. A fiókod biztonsága
- A jelszavadat ne add meg másnak. Mi sem kérjük el soha.
- Javasoljuk a kétlépcsős azonosítás bekapcsolását a Beállításokban.
- Ha úgy látod, hogy más lépett be a fiókodba, változtasd meg a jelszavad, és szólj nekünk.

## 4. Rúnák és rangok
- A rúna és a rang csak a RuneEmpire szerveren és a RuneCenterben használható. Pénzre vagy más értékre nem váltható.
- A RuneCenterben valódi pénzért nem lehet vásárolni. Rangot rúnáért vehetsz.
- A rúnáért vett rangot a szerveren kapod meg. A vásárlás nem vonható vissza.
- Ha ugyanarra a rangra többször veszel napokat, összeadódnak. Ha örökre veszed meg, az a hátralévő napok helyébe lép.
- Az örök rang addig a tiéd, amíg a szerver működik.
- A más játékosnak elküldött rúnát nem tudjuk automatikusan visszavenni. Küldés előtt nézd meg, kinek és mennyit küldesz.
- Ha hiba miatt kaptál vagy veszítettél rúnát vagy rangot, helyreállíthatjuk.

## 5. Mit nem szabad?
- Más fiókjába belépni, vagy ezzel próbálkozni.
- A weboldalt vagy a szervert támadni, túlterhelni, vagy a hibáit kihasználni. Ha hibát találsz, jelezd nekünk.
- Programmal tömegesen regisztrálni vagy adatokat gyűjteni az oldalról.
- Megszegni a játékszerver szabályzatát: [kitöltendő: hol olvasható a szabályzat].

## 6. Némítás, kitiltás, zárolás
Ha megszeged a szabályokat, a csapat némíthat, kitilthat, vagy zárolhatja a fiókodat. A némítás vagy a kitiltás okát és lejártát a főoldaladon látod. Zárolt fiókkal nem tudsz belépni, a zárolás okát a játék írja ki, amikor csatlakozni próbálsz.

Ha nem értesz egyet a büntetéssel, itt fellebbezhetsz: [kitöltendő: hol és meddig].

Némítás vagy kitiltás alatt a rúnáid és a rangjaid megmaradnak, és a RuneCenterben ekkor is vehetsz rangot és küldhetsz rúnát. A lejáró rangok ideje közben is telik.

## 7. Az oldal működése
Igyekszünk, hogy az oldal és a szerver folyamatosan működjön, de karbantartás vagy hiba miatt leállhat. Az oldalt és a játékot fejlesztjük, ezért a rangok, az áraik és a funkciók változhatnak. Ha a szervert végleg leállítjuk, azt előre jelezzük.

## 8. Ha megszűnik a fiókod
A fiókod törlését bármikor kérheted tőlünk. A fiókhoz tartozó rúnákkal és rangokkal ilyenkor ez történik: [kitöltendő].

## 9. Ha ezek a feltételek változnak
A változást az oldalon és a Discordon jelezzük, mielőtt életbe lép. Ha nem fogadod el, kérheted a fiókod törlését.

## 10. Kapcsolat és panasz
Írj nekünk: ${contact}. Ezekre a feltételekre a magyar jog vonatkozik. A fogyasztóként megillető jogaidat ezek a feltételek nem korlátozzák.
`

const privacy = `
**Hatályos:** ${or(validFrom)}

Ez a tájékoztató leírja, milyen adatot kezelünk rólad a RuneCenterben, miért, meddig, és mit kérhetsz tőlünk.

## 1. Ki kezeli az adataidat?
- **Név:** ${or(operator.name)}
- **Cím:** ${or(operator.address)}
- **Elérhetőség:** ${contact}

## 2. Milyen adatot kezelünk, és miért?
**A fiókod.** Játékosnév, e-mail-cím, a jelszavad visszafejthetetlen lenyomata, a regisztráció ideje, és ha bekapcsoltad, a kétlépcsős azonosítás titkosított kulcsa. Ezek nélkül nem tudsz belépni. Az e-mail-címedet a csapat erre feljogosított tagjai is látják, hogy segíthessenek, ha elvesztetted a hozzáférésed. Amíg a regisztrációt nem fejezed be, a megadott nevet, e-mail-címet és a jelszó lenyomatát ideiglenesen tároljuk. Jogalap: a veled kötött szerződés (az ÁSZF) teljesítése.

**Belépések a játékba.** Az első és a legutóbbi játékbeli belépésed IP-címe, valamint a legutóbbi belépésed ideje. A legutóbbi IP-címedet a büntetéseket kezelő rendszer is tárolja, és a büntetésed mellé is felírhatja. A csapat erre feljogosított tagjai látják ezeket, és azt is, mely más fiókok használták ugyanazt az IP-címet, hogy kiszűrjék a csalást és a kitiltás megkerülését. Jogalap: jogos érdek, a szerver és a játékosok védelme.

**A játékod.** A rúnáid és a rúnamozgásaid, a rangjaid, a játékidőd, a napi belépéseid, a barátaid, a kinézeted és a büntetéseid. Ezekből áll össze a főoldalad és a profilod. A rúnamozgásoknál az összeget, az időpontot és a másik felet, a rangvásárlásoknál a rangot, az árat és az időpontot is tároljuk. Jogalap: a szerződés teljesítése, a büntetéseknél jogos érdek.

**Az országod.** Regisztrációkor vagy a weboldalra való első belépésedkor a Cloudflare az IP-címedből megbecsüli az országodat. Ehhez csak az országot tároljuk, az IP-címet nem. A csapat csak összesítve látja, hány játékos van egy országból. Jogalap: jogos érdek, statisztika.

**A csapat műveletei.** Ha a csapat egy tagja módosítja az e-mail-címedet vagy a rúnáidat, vagy kikapcsolja a kétlépcsős azonosításodat, feljegyezzük, hogy ki, mikor és mit változtatott, az e-mail-címnél a régit és az újat, a rúnáknál az indokot is. A csapattag nevét és Google-címét is tároljuk. Jogalap: jogos érdek, a visszaélések megelőzése.

**Próbálkozások száma.** A túl sok kérést IP-cím, játékosnév és e-mail-cím alapján számolva korlátozzuk, hogy ne lehessen jelszavakat próbálgatni. Jogalap: jogos érdek, az oldal védelme.

## 3. Mit látnak rólad a többiek?
A bejelentkezett játékosok láthatják a profilodat: a neved, a kinézeted, a regisztrációd napját, a rangodat, a rúnáid számát, az összes játékidődet, azt, hogy a héten melyik nap mennyit játszottál, a napi sorozatodat és a barátaidat. A barátaid profilján az is látszik, hogy fent vagy-e a szerveren. Ha némítás, kitiltás vagy zárolás van rajtad, látják az okát, az idejét és azt is, ki adta. A kinézetedet a neved alapján bejelentkezés nélkül is le lehet kérni.

Akinek rúnát küldesz, látja a neved és az összeget. Az e-mail-címedet és az IP-címedet a többi játékos nem látja.

## 4. Meddig őrizzük?
- **Fiók és játékadatok:** amíg a fiókod megvan. A törlését bármikor kérheted. [kitöltendő: mennyi idő alatt töröljük, és mi lesz a régóta nem használt fiókokkal]
- **El nem fejezett regisztráció és jelszó-visszaállító kód:** 15 percig használható. A lejártakat a következő regisztráció vagy jelszó-visszaállítás indításakor töröljük.
- **Belépés a weboldalon:** két óra tétlenség után magától lejár.
- **Próbálkozások száma:** legfeljebb egy napig számoljuk, a lejárt számlálókat naponta töröljük.
- **IP-címek:** az elsőt és a legutóbbit, amíg a fiókod megvan. A legutóbbit minden sikeres belépés felülírja.
- **Az alkalmazás hibanaplói:** 14 napig, a Sentryben [kitöltendő].
- **A csapat műveleteinek naplója:** [kitöltendő]
- **A webszerver naplói és a biztonsági mentések:** [kitöltendő]

## 5. Kik segítenek az adatok kezelésében?
- **Tárhely:** ${or(operator.host)}. Itt fut az oldal, a szerver és az adatbázis.
- **Cloudflare:** a weboldal minden kérése rajta keresztül érkezik, és segít kivédeni a támadásokat. Közben látja az IP-címedet.
- **Resend:** elküldi az e-mailjeinket, ezért megkapja az e-mail-címedet és a levelet. A levélben a játékosneved és a kód van.
- **Sentry:** az oldal hibajelentéseit gyűjti az Európai Unióban. A jelentésben benne van a hibás kérés címe és a böngésződ típusa, és előfordulhat benne játékosnév vagy fiókazonosító. A jelszavadat, az e-mail-címedet és az IP-címedet nem küldjük el.
- **Discord:** a főoldalon látszik néhány, a Discord-szerverünkön épp elérhető tag neve, képe és állapota. A képek a Discordtól töltődnek be, ezért a Discord láthatja az IP-címedet.
- **Google:** csak a csapat tagjai lépnek be vele a kezelőfelületre. Játékosként nincs vele dolgod.

Az adataidat nem adjuk el, és reklámra sem használjuk. Ha egy szolgáltató az Európai Unión kívül is kezel adatot, a GDPR szerinti garanciák mellett teheti: [kitöltendő: szolgáltatónként ellenőrizni].

**Automatikus döntések:** büntetést mindig a csapat egy tagja ad, a szerver magától nem.

## 6. Sütik
Csak olyan sütiket használunk, amelyek nélkül az oldal nem működne. Nincs reklám, és nincs látogatottságmérő.

- **runecenter:** a munkamenet sütije, ez tart belépve. Akkor is megkapod, ha nem vagy belépve. Két óra tétlenség után lejár.
- **XSRF-TOKEN:** megvéd attól, hogy más oldal küldjön kérést a nevedben. Ez is két óra után jár le.
- **__cf_bm:** a Cloudflare sütije a robotok kiszűrésére. 30 perc tétlenség után lejár.
- **cf_clearance:** a Cloudflare sütije. Akkor kapod, ha átmentél egy ellenőrzésén, hogy ne kérje újra. Érvényes: [kitöltendő].

Ha egy rúnaküldésre vagy rangvásárlásra nem érkezik válasz, a böngésződ megjegyzi az adatait, hogy az ismétlés ne vonja le kétszer a rúnáidat. Egy óra után már nem használjuk, és a lap bezárásakor törlődik.

## 7. Ha még nem múltál el 16 éves
Ilyenkor a szülőd vagy a gyámod hozzájárulása kell a regisztrációhoz. A szülőd a nevedben is kérheti az adataid megtekintését vagy törlését.

## 8. Mit kérhetsz tőlünk?
- megtudhatod, milyen adatot kezelünk rólad, és másolatot kérhetsz róla
- kérheted a hibás adat javítását
- kérheted az adataid törlését vagy a kezelésük korlátozását
- megkaphatod az adataidat géppel olvasható formában
- tiltakozhatsz a jogos érdeken alapuló adatkezelés ellen

Írj nekünk: ${contact}. Egy hónapon belül válaszolunk. Előtte megkérhetünk, hogy igazold: tiéd a fiók.

## 9. Hova fordulhatsz panasszal?
Ha szerinted rosszul kezeljük az adataidat, először szólj nekünk. Panaszt tehetsz a Nemzeti Adatvédelmi és Információszabadság Hatóságnál (NAIH), vagy bírósághoz is fordulhatsz.

- **Cím:** 1055 Budapest, Falk Miksa utca 9–11.
- **Levelezési cím:** 1363 Budapest, Pf. 9.
- **Telefon:** +36 1 391 1400
- **E-mail:** ugyfelszolgalat@naih.hu (eljárást e-mailben nem lehet indítani)
- **Honlap:** naih.hu
`

const imprint = `
## Az oldal üzemeltetője
- **Név:** ${or(operator.name)}
- **Cím:** ${or(operator.address)}
- **E-mail:** ${or(site.contactEmail)}
${operator.registration ? `- **Nyilvántartásba vevő hatóság és nyilvántartási szám:** ${operator.registration}\n` : ''}${operator.taxNumber ? `- **Adószám:** ${operator.taxNumber}\n` : ''}
## Tárhelyszolgáltató
${or(operator.host, 'kitöltendő: név, cím, e-mail-cím')}

## Minecraft
${site.minecraftNotice}
`

export const legalTexts = {
  aszf: { title: 'Általános Szerződési Feltételek', text: terms },
  adatkezeles: { title: 'Adatkezelési tájékoztató', text: privacy },
  impresszum: { title: 'Impresszum', text: imprint },
} as const

export type LegalTextId = keyof typeof legalTexts

/** The address of one text on the page. */
export const legalTextPath = (id: LegalTextId) => `${LEGAL_PATH}#${id}`
