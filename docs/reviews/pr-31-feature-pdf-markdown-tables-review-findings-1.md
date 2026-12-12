CHANGES_REQUESTED

Beoordeeld `bdbf3e7c695752c6e20988634be5fad91eaf0274` tegen `480bec8ef2a7f09490ebdf2eac7164fbb71b97da`. De twee P2-bevindingen blokkeren de merge. De tabelweergave kan vóór translation-services PR 243 landen zodra deze zijn opgelost. Voor oudere Markdown zonder HTML-tabellen doet de nieuwe blokregel niets.

## P2

### WB31-01 — Een laat antwoord kan de verkeerde reviewset tonen

Open twee bestaande sets kort na elkaar. Laat de tweede set als eerste antwoorden. In een offline controle van de workflow met uitgestelde API-antwoorden wisselde de uitsnede eerst naar set 2 en daarna terug naar set 1. De keuzelijst bleef op set 2 staan. Een oordeel gaat dan naar de set in beeld, terwijl de beoordelaar set 2 geselecteerd ziet. Ook het omgekeerde pad faalt. Geef een oordeel in set 1, open set 2 en laat de bevestiging daarna binnenkomen. De uitsnede blijft bij set 2, maar de score springt naar die van set 1.

Bind de antwoorden van `loadSets`, `loadSet` en `judge` aan de selectie waarvoor ze gestart zijn. Een bevestiging van een oordeel mag alleen de score en positie van de bijbehorende set bijwerken. [Aanvragen voor sets](../../static/src/workflows/pdf-formula-review/index.js#L80) · [Oordeel opslaan](../../static/src/workflows/pdf-formula-review/index.js#L157)

### WB31-02 — De formulereview schrijft het modelantwoord toe aan de download

Open een bestaand afgewezen item onder **Refused**. Boven het KaTeX-beeld staat **Download**. Bij `against` en `without` bevat `shown` het afgewezen modelantwoord. De writer bewaart op die plek brontekst of een bronmarkering. Dit geldt voor alle 54 afgewezen items in de zeven aanwezige reviewsets. Ook bij genomen formules geeft **Download** een te ruime belofte. Er staan 28 genomen inline getalformules in die sets. De writer schrijft die als tekst, terwijl beide Workbench-weergaven ze als KaTeX of als geschreven LaTeX aanduiden.

Label de render volgens zijn herkomst, bijvoorbeeld **Model answer** bij afwijzing en **Accepted LaTeX** bij aanvaarding. Beschrijf `formulas_taken` als het aantal aanvaarde lezingen. De PR-tekst belooft bovendien beoordeling van iedere formule van een run. De zeven sets tellen samen 71 uitkomsten alleen onder **Not judged**. Beschrijf die grens in de PR. [Kop in de formulereview](../../static/src/workflows/pdf-formula-review/index.js#L44) · [Telling in de Markdown-weergave](../../static/src/workflows/pdf-markdown/index.js#L255) · [Samenstelling reviewset](../../../translation-services-markdown/app/tools/formula_review/sets.py#L79) · [Getallen in de writer](../../../translation-services-markdown/packages/omnidoc/src/omnidoc/writers/markdown.py#L555) · [PR 31](https://github.com/Bobcat/llm-workbench/pull/31)

## P3

### WB31-03 — De browsercheck toetst beperkt wat de OK-regel over HTML zegt

`raw` telt alleen `script`, `iframe` en `object`. Een renderer die de letterlijke scripttekst verwijdert, kan die assertie nog steeds halen. `foreign` toetst één afwijkende celopening. De README en de OK-regel formuleren een algemene garantie. Toets in `raw` ook dat de brontekst zichtbaar blijft en formuleer de garantie rond de gemeten gevallen. [Asserties](../../tests/browser/check_pdf_markdown_view.py#L193) · [OK-regel](../../tests/browser/check_pdf_markdown_view.py#L257) · [README](../../README.md#L448)

## Gecontroleerd

- Drie bestaande writerfixtures leverden in Node één tabel per blok en respectievelijk 3, 6 en 1 cellen. In de derde fixture bleven de entiteiten, de brondollar, het regeleinde, de bestemming van de link en de formule behouden in de HTML vóór DOMPurify. De regel accepteert op constructieniveau ook een lege tabel en spans met waarde 1. De writer gebruikt zulke spans niet. Inhoud buiten de herkende celonderdelen wordt opnieuw ge-escapet. Een losse `</a>` blijft tekst en herkend writercommentaar blijft onzichtbaar. [Fixtures](../../../translation-services-markdown/packages/omnidoc/tests/test_markdown_writer.py#L957) · [Tabelpassage](../../static/src/workflows/pdf-markdown/index.js#L362)
- De route rendert Markdown met `html: false`, geeft KaTeX `trust: false` en past DOMPurify toe vóór invoeging. In de code zag ik geen pad waar willekeurige writertekst als actieve HTML in de weergave terechtkomt. De gewone PDF-upload controleert haar generatie na de bestandslezing, de aanmaak, het statusantwoord en het ophalen van de drie artefacten. De renderer in Node zette alle 467 getoonde formules uit de aanwezige reviewsets. Voor de uitsnede verifieert de service het paginabeeld met de hash uit het record. [Renderer](../../static/src/workflows/pdf-markdown/index.js#L314) · [Upload en polling](../../static/src/workflows/pdf-markdown/index.js#L167) · [Uitsneden](../../../translation-services-markdown/app/tools/formula_review/sets.py#L67)
- De door de auteur gemelde browsercheck en pytest-suite zijn niet herhaald. De gerichte Chromium-controle stopte bij het starten omdat Chromium geen bruikbare sandbox had. De aanvullende metingen draaiden in Node. Er zijn geen aanvragen naar een instantie gestuurd.

## Architectuur en OmniChat

De shell registreert beide workflows, de API-client bundelt de serviceaanroepen en translation-services beheert de reviewsets en uitsneden. De PDF naast de Markdown en een download van hetzelfde verzoek geven OmniChat een bruikbare manier om resultaat en bron te vergelijken. Bij hergebruik zijn de schrijfregels en de veilige weergave één contract. Deel de KaTeX- en DOMPurify-instellingen die de twee workflows nu elk definiëren zodra die weergave ook in OmniChat nodig is.
