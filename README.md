<div align="center">

<img src="center.runeempire.net/frontend/public/icon-256.png" width="120" alt="A RuneEmpire logója">

# RuneCenter

**A RuneEmpire Minecraft-szerver weboldala**

Egy fiók a weboldalhoz és a játékhoz.

<br>

<img src="dokumentacio/kepek/fooldal.jpg" width="900" alt="A RuneCenter főoldala: a játékos neve és 3D-s figurája, a napi sorozata, a rúnái, a játékideje, a rangja és a barátai">

</div>

## Mi ez?

A **RuneEmpire** egy magyar Minecraft-szerver, a **RuneCenter** pedig a hozzá tartozó weboldal. A játékos itt regisztrál, és ugyanazzal a névvel és jelszóval lép be a szerverre is.

Sok minden, amihez a játékban parancsokat kellene beírni, itt egy helyen, böngészőből is elérhető: a fiók beállításai, a statisztikák, a rúnák és a rangok. A szerver csapata pedig egy külön felületen kezeli a játékosokat és a rangokat.

Az oldal a szerver valódi adataival dolgozik. Ha valaki rúnát küld vagy rangot vesz a weboldalon, az a játékban is megtörténik.

## Mit tud?

### Fiók

- Regisztráció e-mailben kapott kóddal
- Belépés, jelszóváltoztatás és elfelejtett jelszó
- Kétlépcsős azonosítás: a jelszó mellé egy kód is kell a telefonról

### Főoldal

- Rúnák, játékidő, rang és büntetés egy helyen
- Napi sorozat: hány napja lép be valaki megszakítás nélkül
- A heti játékidő napokra bontva
- A barátok, és hogy ki van éppen a szerveren
- A játékos saját kinézete 3D-ben

### Rúnák és rangok

A **rúna** a szerver játékbeli pénze.

- Rangvásárlás rúnáért, 30 vagy 90 napra, egyes rangoknál örökre
- Rúnaküldés egy másik játékosnak
- Napló, amelyben minden rúnamozgás visszanézhető

<img src="dokumentacio/kepek/rangok.jpg" width="900" alt="A Rangok oldal: öt rang a kártyáján, az árával és a játékbeli kinézetével">

### Játékosok

- Játékosok keresése név alapján
- Nyilvános profil a bejelentkezett játékosoknak: statisztikák, rang és barátok

### Management

A szerver csapatának külön felülete, saját, második belépéssel.

- Áttekintés: regisztrációk, aktív játékosok, és hogy melyik országból játszanak
- Játékosok kezelése: e-mail-cím cseréje, kétlépcsős azonosítás kikapcsolása, rúna jóváírása és levonása
- Rangok létrehozása és szerkesztése, képekkel és árakkal
- Napló arról, hogy a csapatból ki mit módosított

<img src="dokumentacio/kepek/management.jpg" width="900" alt="A Management áttekintése: regisztrációk havonta, friss műveletek és a játékosok országai a térképen">

## Telefonon is

Minden oldal telefonra is elkészült, saját alsó menüvel.

<p align="center">
  <img src="dokumentacio/kepek/telefon-fooldal.jpg" width="270" alt="A főoldal telefonon">
  &nbsp;
  <img src="dokumentacio/kepek/telefon-rangok.jpg" width="270" alt="A Rangok oldal telefonon">
  &nbsp;
  <img src="dokumentacio/kepek/telefon-atutalas.jpg" width="270" alt="Rúnaküldés telefonon">
</p>

## Kik készítették?

| Név | Szerep |
|---|---|
| **Téwald Patrik** | Fullstack: backend, frontend, és az oldal összekötése a Minecraft-szerverrel |
| **Bőhm Boglárka** | Frontend: az oldalak tervezése |
| **Szabotin Hunor** | Backend, főleg az adatbázis |

### Ki mit csinált?

Az oldalakat és az adatbázist közösen terveztük meg. A kódot Patrik fejlesztette, ő nézte át a változásokat diff alapján, és ő töltötte fel őket. Ezért a legtöbb commit akkor is az ő nevén van, ha a többiek is részt vettek a munkában.

**Bőhm Boglárka** részt vett az oldalak megtervezésében, és hibák javításában is segített. A Figma-tervet ő töltötte fel ([`c16df83`](https://github.com/PatriksGit/Vizsgaremek/commit/c16df83)). Az oldalak kinézetének fontosabb commitjai:

| Terület | Commitok |
|---|---|
| Belépés és regisztráció | [`741ae19`](https://github.com/PatriksGit/Vizsgaremek/commit/741ae19), [`b7d4837`](https://github.com/PatriksGit/Vizsgaremek/commit/b7d4837) |
| Elfelejtett jelszó | [`2143821`](https://github.com/PatriksGit/Vizsgaremek/commit/2143821) |
| Főoldal | [`7a3b319`](https://github.com/PatriksGit/Vizsgaremek/commit/7a3b319), [`a2faeea`](https://github.com/PatriksGit/Vizsgaremek/commit/a2faeea) |
| Menü gépen és telefonon | [`6125161`](https://github.com/PatriksGit/Vizsgaremek/commit/6125161), [`aaa4f06`](https://github.com/PatriksGit/Vizsgaremek/commit/aaa4f06), [`9675a98`](https://github.com/PatriksGit/Vizsgaremek/commit/9675a98) |
| Töltő állapotok és értesítések | [`1e5c10c`](https://github.com/PatriksGit/Vizsgaremek/commit/1e5c10c), [`d793889`](https://github.com/PatriksGit/Vizsgaremek/commit/d793889) |
| Rangok | [`8a2c426`](https://github.com/PatriksGit/Vizsgaremek/commit/8a2c426), [`e7db3a7`](https://github.com/PatriksGit/Vizsgaremek/commit/e7db3a7) |
| Játékosok és profil | [`c2b85b1`](https://github.com/PatriksGit/Vizsgaremek/commit/c2b85b1), [`0d5d9c9`](https://github.com/PatriksGit/Vizsgaremek/commit/0d5d9c9) |
| Beállítások | [`4cade27`](https://github.com/PatriksGit/Vizsgaremek/commit/4cade27), [`ead768b`](https://github.com/PatriksGit/Vizsgaremek/commit/ead768b) |
| Management | [`ab3430b`](https://github.com/PatriksGit/Vizsgaremek/commit/ab3430b), [`6285503`](https://github.com/PatriksGit/Vizsgaremek/commit/6285503) |
| Rúnanapló és átutalás | [`c76ebc0`](https://github.com/PatriksGit/Vizsgaremek/commit/c76ebc0), [`e2c65d5`](https://github.com/PatriksGit/Vizsgaremek/commit/e2c65d5), [`e225ddf`](https://github.com/PatriksGit/Vizsgaremek/commit/e225ddf) |
| Az összes oldal végső simítása | [`aa06866`](https://github.com/PatriksGit/Vizsgaremek/commit/aa06866), [`c16972c`](https://github.com/PatriksGit/Vizsgaremek/commit/c16972c) |

**Szabotin Hunor** a backendben segített, főleg az adatbázis megtervezésében. Az első adatbázis-diagramot ő töltötte fel ([`707ef07`](https://github.com/PatriksGit/Vizsgaremek/commit/707ef07)). Az adatbázis fontosabb commitjai:

| Terület | Commitok |
|---|---|
| A weboldal saját adatbázisa | [`bb86850`](https://github.com/PatriksGit/Vizsgaremek/commit/bb86850), [`da80315`](https://github.com/PatriksGit/Vizsgaremek/commit/da80315) |
| Az adatbázis-lekérdezések listája és a tárolt eljárások első változata | [`5e7ee85`](https://github.com/PatriksGit/Vizsgaremek/commit/5e7ee85), [`0e21480`](https://github.com/PatriksGit/Vizsgaremek/commit/0e21480) |
| Megerősítésre váró regisztrációk | [`2685d3b`](https://github.com/PatriksGit/Vizsgaremek/commit/2685d3b), [`941af9e`](https://github.com/PatriksGit/Vizsgaremek/commit/941af9e), [`fd92b34`](https://github.com/PatriksGit/Vizsgaremek/commit/fd92b34) |
| Jelszó-visszaállító kódok | [`1b210a0`](https://github.com/PatriksGit/Vizsgaremek/commit/1b210a0) |
| Zárolt fiókok | [`d85f1ab`](https://github.com/PatriksGit/Vizsgaremek/commit/d85f1ab) |
| Statisztikák és barátok a játék adatbázisaiból | [`85c54ef`](https://github.com/PatriksGit/Vizsgaremek/commit/85c54ef), [`11ee8c2`](https://github.com/PatriksGit/Vizsgaremek/commit/11ee8c2) |
| Rangok és áraik | [`cbc8188`](https://github.com/PatriksGit/Vizsgaremek/commit/cbc8188), [`6113863`](https://github.com/PatriksGit/Vizsgaremek/commit/6113863), [`4ffbfe7`](https://github.com/PatriksGit/Vizsgaremek/commit/4ffbfe7), [`72c39c5`](https://github.com/PatriksGit/Vizsgaremek/commit/72c39c5) |
| Menedzserek és a csapat naplója | [`eb3ae0d`](https://github.com/PatriksGit/Vizsgaremek/commit/eb3ae0d), [`ab3430b`](https://github.com/PatriksGit/Vizsgaremek/commit/ab3430b), [`5ea4dcc`](https://github.com/PatriksGit/Vizsgaremek/commit/5ea4dcc) |
| Játékosok országai | [`e181134`](https://github.com/PatriksGit/Vizsgaremek/commit/e181134) |
| Időpontok tárolása | [`dc83841`](https://github.com/PatriksGit/Vizsgaremek/commit/dc83841) |

A RuneCenter a *Szoftverfejlesztő és -tesztelő* szakma vizsgaremekének készült.

## Hol tart most?

Az oldal funkciói elkészültek, most a béta indulására készülünk.

---

<sub>A képeken kitalált játékosok és számok láthatók. Nem hivatalos Minecraft-termék. Nem a Mojang vagy a Microsoft hagyta jóvá, és nem áll kapcsolatban velük.</sub>
