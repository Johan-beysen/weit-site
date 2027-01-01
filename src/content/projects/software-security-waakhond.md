---
title: "Software Security Waakhond"
category: "security / automation"
year: 2026
summary: "Software bestaat grotendeels uit onderdelen van anderen. Deze waakhond controleert elke dag of daar bekende veiligheidslekken in zitten, en slaat alarm als dat nodig is. Gebouwd met bestaande, open bouwstenen en net genoeg eigen code om het te laten werken zoals ik het wil."
stack: ["Cloudflare Workers", "TypeScript", "Cloudflare D1", "CycloneDX", "OWASP cdxgen", "OSV.dev", "GitHub Actions", "Discord"]
---

## Het probleem

Een moderne website of applicatie bestaat maar voor een klein deel uit eigen code. De rest zijn packages van anderen, die op hun beurt weer packages van anderen gebruiken. Over zes projecten heen zijn dat er bij mij bijna 800.

Wat vandaag veilig is, kan morgen een bekende kwetsbaarheid hebben zonder dat er één letter aan je project veranderd is. De vraag is dus niet alleen "is dit veilig bij oplevering?", maar ook: **wie merkt het als dat verandert?**

<figure>
  <img src="/projects/software-security-waakhond/hoe-het-werkt-nl.webp" alt="Schema: de ingrediëntenlijst van je project en een databank met bekende lekken gaan naar de Software Security Waakhond, die elke dag vergelijkt en zorgt voor een melding, een dashboard en een actiepunt" width="640" height="400" loading="lazy" />
  <figcaption>Hoe het werkt, in één beeld.</figcaption>
</figure>

## Eerst kijken wat er al bestaat

Zelf bouwen is niet de eerste reflex. Er bestaan goede oplossingen, dus de eerste vraag is of een daarvan past.

| Optie | Afweging |
|-------|------|
| OWASP Dependency-Track | Volwassen open source platform voor SBOM-beheer, maar met een eigen server en databank om te onderhouden. Te zwaar voor een handvol projecten. |
| GitHub Dependabot | Stelt updates voor, rechtstreeks in de repository, maar werkt per repository. Ik wil één overzicht, ook over projecten die niet op mijn account staan. |
| Commerciële scanners | Veel functies, rapportering en support, maar ook nog een platform, nog een account, en een werkwijze die je er gratis bij krijgt. |

Dependabot bleef, want updates voorstellen doet het prima. Wat ontbrak was het overzicht: één plek, één melding, op een moment dat mij past.

## Bestaande bouwstenen, WeIT-sausje

Het moeilijke werk is al gedaan door mensen die er beter in zijn. Een eigen kwetsbaarheidsdatabank of een eigen SBOM-formaat bouwen zou zonde van de tijd zijn. Wat ik wel zelf schreef, is het deel dat alles verbindt en zich aan mijn manier van werken aanpast.

| Bouwsteen | Rol |
|------|------|
| CycloneDX | Open standaard voor de SBOM, de ingrediëntenlijst van je software. |
| OWASP cdxgen | Maakt die lijst automatisch op basis van het project. |
| OSV.dev | Open databank met bekende kwetsbaarheden, per package en versie. |
| Cloudflare Workers + D1 | Draait de dagelijkse scan en bewaart de historiek. Geen server om te onderhouden. |
| Cloudflare Access | Schermt het dashboard af. |
| Discord en GitHub Issues | Meldingen op plekken waar ik toch al kijk. |

Het sausje zit in de details:

- **Eén melding, geen herhaling.** Een kwetsbaarheid wordt één keer gemeld, tenzij ze na het doorvoeren van de oplossing opnieuw opduikt.
- **Een oplossing, niet alleen een probleem.** Bij elke melding staat de ernst en, als die er is, de versie waarin het opgelost is.
- **Elke dag een status per project.** Ook als alles in orde is, komt er een melding met een overzicht per project. Blijft het stil, dan weet ik dat er iets stuk is.
- **Niet gecontroleerd is niet hetzelfde als veilig.** Lukt het ophalen van een project niet, dan staat dat er met de reden bij. Openstaande kwetsbaarheden worden dan niet stilletjes als opgelost afgevinkt.
- **Meldingen wanneer ik het wil.** Ze komen binnen op mijn eigen kanaal, één keer per dag, op een moment dat mij past. Zo kunnen de alerts blijven aanstaan zonder dat ik er hinder van heb.
- **Ook wat buiten de lijntjes valt.** Een script dat rechtstreeks van een CDN komt, staat in geen enkele pakketlijst. Zulke onderdelen kan ik zelf aan de SBOM toevoegen, zodat ze gewoon mee gecontroleerd worden.
- **Een geheugen.** Een afgeschermd dashboard toont wat openstaat, wat opgelost is en hoe dat evolueert. Met een knop om meteen opnieuw te scannen, want na een update wil ik niet tot morgen wachten.

<figure>
  <img src="/projects/software-security-waakhond/melding.webp" alt="Voorbeeld van twee meldingen: een kritieke kwetsbaarheid in het project webshop met de versie die ze oplost, en het dagelijkse overzicht met een status per project" width="720" height="392" loading="lazy" />
  <figcaption>Zo ziet een melding eruit. Nagemaakt voorbeeld met fictieve projecten.</figcaption>
</figure>

<figure>
  <img src="/projects/software-security-waakhond/dashboard.webp" alt="Dashboard met het aantal openstaande en opgeloste kwetsbaarheden, de verdeling per ernst, de evolutie over tijd en de details per project" width="1100" height="1030" loading="lazy" />
  <figcaption>Het dashboard, met fictieve projecten en cijfers.</figcaption>
</figure>

## De SBOM houdt zichzelf bij

Monitoring is maar zo goed als de lijst die ze controleert. Een SBOM die je met de hand moet bijwerken, is na een maand verouderd. Daarom zit het bijhouden in de workflow zelf.

**Bij een nieuw project** hoort de SBOM bij de basisopzet, net als versiebeheer. Het generatiescript, de controle bij elke commit en de GitHub Action gaan er meteen in. Daarna volstaat één regel configuratie om het project in de dagelijkse scan op te nemen.

**Bij een aanpassing in een bestaand project** gebeurt dit:

1. Een dependency wordt toegevoegd, bijgewerkt of verwijderd.
2. Een pre-commit hook merkt dat op, maakt de SBOM opnieuw en neemt ze mee in dezelfde commit.
3. Een GitHub Action doet die controle na de push nog eens over, voor het geval de hook niet actief was.
4. De volgende dagelijkse scan werkt automatisch met de nieuwe lijst.

De SBOM wijzigt enkel als de dependencies echt wijzigen. Zo blijft de geschiedenis leesbaar en betekent een verschil ook echt iets.

## Wat het oplevert

De eerste scans vonden samen 111 meldingen over alle projecten heen. Diezelfde dag stond de teller op nul. Niet omdat de tool iets oplost, wel omdat duidelijk werd wat er moest gebeuren en in welk project.

## Waarom dit project

IT moet werken zoals jij het wil, niet andersom. Soms betekent dat een bestaand pakket, soms maatwerk, en vaak iets ertussenin: degelijke bestaande onderdelen, met net genoeg eigen werk om ze te laten passen.

## Status

Dagelijks in gebruik. Nieuwe projecten gaan er standaard in mee.
