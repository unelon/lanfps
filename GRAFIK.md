# LAN FPS · Udpost 07

> Udpost 07 er sin egen bane (`udpost`) med samme plan som Arena, som har beholdt sit eget udseende. Surströmming kan også købes i almindelige rum på WiFi. Tallene nedenfor er målt, før stationen blev lagt sammen med resten af spillet.

På pladsen ved **A · Rødderne** kan man se vandfaldet gennem buen af rødder. Følg de orange markeringer. **Mid · Kløften** går under forskningsstationens gangbroer. De turkise skilte leder til **B · Grotten** med mineraler, en åben lysskakt og vand, der løber ud over gulvet. De to startområder har hver sit symbol på porten, et landingsfartøj i syd og en blomst i nord.

## Spil

Åbn [spillet](http://localhost:5210/) eller kør [Start spil.cmd](Start%20spil.cmd) på Windows. Vælg **Play with bots** eller brug `npm run host` til et fælles spil på WiFi. Se [README](README.md) for opsætning af Node og installation.

- Under **Settings → Controls** kan **Zoom sensitivity ratio** sættes fra 0,010 til 3,000 i trin på 0,001. Standardværdien 1,000 bevarer hastighederne. Faktoren ganges på 0,46 ved første zoom og 0,20 ved andet zoom. Den ændrer ikke musens normale hastighed.
- Hver handling har tre felter. Vælg et felt og tryk en tast, en museknap eller rul hjulet. Backspace rydder et felt. Esc annullerer. **Jump with Space + Wheel up + Wheel down** sætter alle tre på én gang. Det flytter hjulet fra våbenskift til hop. Taltasterne vælger stadig våben. Gamle bindinger bevares indtil du ændrer dem.
- Efter første klik bliver lydene indlæst i Web Audio. Spillet vælger en af tre forskellige “av”-optagelser, når din spiller bliver ramt. Samme klip vælges aldrig to gange i træk. Flere hagl inden for 145 ms udløser ét råb. Hop har sin egen lyd med afstandsdæmpning for andre spillere.
- **Bombelyden** starter ved afsluttet plantning. Den følger kampens ur, også efter pause og ved sen tilslutning. Ved eksplosionen 40 sekunder senere spiller optagelsens efterklang videre. Desarmering stopper lyden. Styr lydstyrken under **Settings → Sound → Music**.
- **Surströmming** koster $400 og fylder én granatplads. Køb med **B → 8 → 8** mod bots. Vælg med **4**, hold skudknappen inde og slip for at kaste. Den grønne sky udvider sig til 5,6 m i radius og varer 11 sekunder. Når man træder ind, får man ét skub og tre sekunders bølgende kamera uden tab af liv. Det gælder også kasteren og holdkammerater. En mur blokerer skubbet. Går man ud og ind igen, kan man blive ramt på ny.
- På WiFi vælger værten **Surströmming instead of gas** ved oprettelse. I dette rum er dåsen på **B → 8 → 3**. Spil med opdateret vært og klienter. De gamle klienter viser fortsat den almindelige gas. Almindelige rum beholder originalens gasgranat og skade. Serveren håndterer skubbet. Valget genbruger granatens eksisterende netværks-id og et præfiks i rumnavnet. Kollisioner, startpositioner, standardpriser, ruter og pakkeskemaer er bevaret.

## Grafik

High er standard med automatisk justering af opløsningen. Prøv Medium på en bærbar og Competitive for at spare på lys, refleksioner og smådetaljer. Gasskyer og røg vises på alle profiler. Under **Settings → Graphics** kan de enkelte indstillinger finjusteres.

- **Lys og vand.** HDR-himmel, PMREM til indirekte spejlinger, ACES, retningslys med filtrerede skygger, kontaktmørkning fra dybdekortet og en fælles plan spejling for pytter. Blender Cycles beregner diffust lys og ambient occlusion til stationens faste flader i et 2048² lyskort. Det dækker bygningerne og lamperne. Trækronerne supplerer med dynamiske skygger. Volumetrisk lys bruger et 3D-felt og 12 eller 24 prøver i reduceret opløsning.
- **Regnskov.** Stammer, rodnet, klipper, hule, lianer, vandfald og planter er bygget som geometri i Three.js. Bladene har vind, lysende årer og modlys. Instanser, afstandsgrænser og frustum culling begrænser tegnearbejdet. Små detaljer udelades fra spejlingen. De store former ligger primært over ruterne og uden for gangarealet.
- **Våben og dragter.** [Blender-projektet](art/Harbor.blend) indeholder våben, hænder og figurdele. Spillet samler det komprimerede GLB-bibliotek med PBR-materialer, holdfarver og et skelet med ni knogler. Arme og ben styres med invers kinematik. Førstepersonsvåben har deres eget kamera og lys. Lysspredning i huden er en lokal tilnærmelse. Våben og dragter har stadig en tydelig stilisering.
- **Kamp.** Den lokale rendering genbruger lys og partikler til skud, hylstre, træf, eksplosioner, røg og stank. Partikelbufferen har 1.536 pladser. Spillet sender ingen separate partikeldata over nettet.

## Visuel kontrol

Først blev våben, station, lys og kamp gennemgået i flere omgange. Derefter blev udsigten ved A sammenlignet med konceptbilledet i tre omgange i `qa/roots1` til `qa/roots3`. Efter overførslen til resten af banen blev `qa/wild`, `qa/wild2` og `qa/ports` gennemgået. De vigtigste rettelser var følgende.

| Observation | Ændring |
| --- | --- |
| Flade, gentagne vægge | Slid, paneler, afløb, rør, glas, kabler og mos |
| For lidt dybde på gulvet | Våde felter, ruhed, kontaktmørkning og spejlinger |
| Våben og hænder hang dårligt sammen | Greb, armplacering, materialer og UV-retning rettet |
| Optik og mindre våbendele så løse ud | Beslag, skinne og mekaniske detaljer justeret |
| Figurer kunne anes for tydeligt gennem røg | Skyens tæthed og dækning kontrolleret på fem profiler |
| For grafisk eksplosion og utydelig dåse | Lag af glød, røg og partikler samt centreret etiket |
| A manglede dybde og udsigt til vandfaldet | Rødder løftet, forgrunden varieret og vandets lysstyrke dæmpet |
| Mineraler hang frit i B | Krystalklynger bundet til loftets faktiske punkter |
| Bark og sten stak ind over ruten | To træer og en klippe flyttet og kontrolleret igen |
| Anonyme startporte og svær orientering | Unikke portsymboler, lys og retningsskilte taget fra spillerens synsvinkel |

Billederne er taget fra spillet i Chrome ved 1280 × 720. Nogle optagelser bruger en fast kameravinkel og skjult HUD. Mappen [qa/outpost](qa/outpost/) er lokal og ignoreret af Git. Se [A](qa/outpost/roots.jpg), [Mid](qa/outpost/gorge.jpg), [B](qa/outpost/cave.jpg), [syd](qa/outpost/pad.jpg), [nord](qa/outpost/station.jpg), [figurer](qa/outpost/players.jpg), [eksplosion](qa/outpost/blast.jpg), [stank](qa/outpost/stench.jpg), [zoom](qa/outpost/sensitivity.jpg) og [taster](qa/outpost/controls.jpg). De 33 billeder med navnet `weapon-*` viser udstyret i hånden.

## Målinger fra spillet

Chrome kørte skjult på en stationær NVIDIA GeForce RTX 4070 med ANGLE og D3D11. Vinduet var 1920 × 1080. VSync, automatisk opløsning og FPS-loft var slået fra. Hver måling varede ca. 8,5 sekunder efter 65 opvarmningsbilleder. Kameraet bevægede sig ved A med ti aktive figurer, bots, animationer, 93–94 ekstra skudeffekter, nedslag, eksplosioner, røg og partikler. Kun under denne måling var skade slået fra, så alle ti forblev i live.

| Profil | Renderet | FPS | 1 % low | ms/billede | CPU ms | GPU ms | Tegnekald | Mio. trekanter | Teksturer MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Competitive | 1920×1080 | 864,3 | 459,6 | 1,157 | 0,926 | 0,803 | 191 | 0,60 | 59,3 |
| Low | 1536×864 | 851,8 | 417,4 | 1,174 | 0,932 | 0,743 | 188 | 0,60 | 77,3 |
| Medium | 1728×972 | 403,6 | 208,7 | 2,478 | 2,191 | 2,172 | 475 | 1,93 | 106,0 |
| High | 1920×1080 | 451,7 | 250,6 | 2,214 | 1,950 | 2,002 | 498 | 2,16 | 214,9 |
| Ultra | 1920×1080 | 339,0 | 165,0 | 2,950 | 2,609 | 2,730 | 506 | 2,16 | 258,4 |

- Den sidste måling på Ultra var 339 FPS og 165 FPS i 1 % low. Den foregående gav 353 og 222. Enkelte målinger kan bytte om på rækkefølgen af profilerne. 1 % low er 1000 divideret med gennemsnittet af de langsomste 1 % af billedtiderne i ms.
- Spillet og HDR-himlen var klar efter 3,33 s ved lokal indlæsning. Det tager 31,5 MiB at gemme de 34 grafikfiler i `public/harbor`. Der er ikke målt kold start over WiFi.
- Ved profilskift var de længste opvarmningsbilleder 1.358 ms for Competitive og 1.552 ms for Medium. Der blev linket nye shaderprogrammer under begge. Tallene inkluderer også opsætning og overførsel af ressourcer. Efter opvarmning forekom et enkelt nyt link i hver af de to profiler med henholdsvis 12,3 og 10,9 ms målt på CPU-siden. De øvrige profiler fik ingen nye links i målevinduet. Længste målte interval på Ultra var 8,5 ms. Vælg gerne profil før kampstart.
- CPU-tiden dækker simulation og afsendelse af tegnekommandoer inklusive eventuel ventetid. GPU-tiden kommer fra WebGL-timerforespørgsler. De to målinger overlapper. Tegnekald og trekanter tæller også skygger og refleksioner. Teksturforbruget er et estimat ud fra observerede WebGL-allokeringer. Renderbuffere, geometri og driverens reservationer er udeladt. Samlet VRAM er ukendt.
- [Rå data](qa/outpost/profile.json) ligger i den lokale testmappe. Testen måler gennemløb i en skjult browser. Den garanterer ingen bestemt billedhastighed på laptops, ved længere kampe eller med ti mennesker på WiFi.

## Funktionstest

- `npm run check` godkendte Arena og fandt 146 frie pladser ved hvert bombsite. Testen for massiv naturgeometri fandt ingen hjørnepunkter i store stammer, basalt eller grotteloft over åbne celler mellem 0,08 og 4,5 m. Den dækker ikke alle trekantflader og blade.
- 6.000 sammenhængende simulationstrin med seed 245 matchede originalen på position, liv, penge, hold, våbenplads og kampstatus. En kamp på 24 runder med seed 100 gav identisk statistik bortset fra beregningstid. Botternes egen kontrol registrerede fire tilfælde af fastkørsel omkring x 46 og z 41 i begge versioner. Navigationen er derfor bevaret med den kendte begrænsning.
- Seks automatiske tests dækker køb, kast, skub, genindtræden, udløb, mure, tilskuere og kompatibilitet. I et lokalt WiFi-rum med to Chrome-klienter så begge skyen. Kasteren blev skubbet, beholdt 100 HP, og kameraet faldt til ro. I almindelige rum blev en gammel og en ny klient også prøvet med både den oprindelige og den nye server. Begge så to normale gasskyer og samme skade.
- Chrome gemte 0,818 og de tre hopbindinger efter genindlæsning. Testen målte begge zoomhastigheder og aktiverede hvert hop separat. Web Audio afkodede hoplyden og de tre stemmer. Tre hop og tre træffere startede de forventede lydbuffere. Filerne matcher originalerne byte for byte. Højttalerlyd og oplevet lydstyrke er ikke vurderet.

## Gentag lokalt

Brug Node 22.12 eller nyere til Vite. De lokale testkørsler brugte Node 24, Chrome og Playwright, som skal kunne findes af Node ved browsertest. Playwright er kun et testværktøj. Kør fra projektroden.

```sh
npm run build
npm run check
node scripts/sim.js 1 1
node scripts/herring.test.js
node scripts/visual.js outpost all
node scripts/visual.js outpost profile
node scripts/visual.js outpost controls
node scripts/visual.js outpost bomb
node scripts/visual.js outpost lan
```

Til blandede versioner skal en kopi af basisversionen bygges i en tom `qa/oldgame`. Brug f.eks. `git archive --format=zip --output=qa/base.zip 6cd4677`, pak den ud i `qa/oldgame` og kør `npm ci` og `npm run build` i kopien. Kør så `node scripts/compat.js` fra den opdaterede projektrod.

## Blender og kilder

De færdige filer følger med spillet og kræver ingen eksterne assetservere. Ved regenerering overskriver følgende kommandoer de afledte grafikfiler og det genererede Blender-projekt. Gem egne Blender-ændringer separat først. Sæt `WEAPONS_DIR` til den lokale Classic Weapons Pack, hvis den ligger et andet sted end på udviklingsmaskinen.

```sh
blender -b --factory-startup -P art/harbor.py
blender -b --factory-startup -P art/detail.py
node art/layout.js
blender -b --factory-startup -P art/bake.py
```

- Blender 5 genererer modellerne og eksporterer med Meshopt. Tre af våbnene bygger på AK47, M700 og MP5 fra Stein Games’ lokale Classic Weapons Pack. Se [CC0-licensen](art/Stein-Games-CC0.txt). `art/detail.py` overfører normaler fra en detaljeret panelmodel. `art/layout.js` og `art/bake.py` forbinder banens UV-felter og lamper med Cycles.
- Himmel og materialer fra Poly Haven er udgivet under [CC0](https://polyhaven.com/license). Himlen er [Industrial Sunset Pure Sky](https://polyhaven.com/a/industrial_sunset_puresky). Stationen bruger [Asphalt 02](https://polyhaven.com/a/asphalt_02), [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004), [Wooden Planks](https://polyhaven.com/a/wooden_planks) og [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet). Skoven bruger [Bark Brown 02](https://polyhaven.com/a/bark_brown_02), [Rock Face 03](https://polyhaven.com/a/rock_face_03) og [Mossy Rock](https://polyhaven.com/a/mossy_rock).
- Lydene er brugerens lokale `Av/Ramt - av 1.mp3` til `Ramt - av 3.mp3` samt `CarniStrike/Jump 1.mp3` og `Bombe riser.mp3`. De ligger uændret i `public/sounds` som `av-1.mp3`, `av-2.mp3`, `av-3.mp3`, `jump.mp3` og `bombe-riser.mp3`. Der er ikke forudsat en offentlig licens til disse optagelser.
