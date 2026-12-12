CHANGES_REQUESTED

Beoordeeld `3d382a8f27ef792346e295d2caba3835e9be699f` tegen `152b0b1`. PR 31 kan na de twee P2-fixes naar `main`.

## P2

### WB31-01 — Herladen kan een opgeslagen oordeel uit beeld houden

Geef een oordeel op een open item en klik op **Reload** terwijl het opslaan loopt. Als de set vóór het opslaan wordt gelezen, toont de nieuwe weergave het item als open. Zodra de service het oordeel bevestigt, werkt `judge` het oude setobject bij. De controle op objectidentiteit laat de bevestiging vervolgens vallen, terwijl dezelfde set alweer zichtbaar is. In een offline controle van de workflow met uitgestelde API-antwoorden bleven het item en de oude score staan. Een tweede reload toonde het opgeslagen oordeel en haalde het item uit **Open**. De beoordelaar kan daardoor hetzelfde item opnieuw beoordelen.

Stem het laden van dezelfde set af op een lopend oordeel. Laat de leesactie na het opslaan plaatsvinden, of werk na bevestiging de actuele weergave van die set bij. Houd de generatiecontrole voor een inmiddels gewijzigde selectie. [Herladen en selecteren](../../static/src/workflows/pdf-formula-review/index.js#L82) · [Oordeel verwerken](../../static/src/workflows/pdf-formula-review/index.js#L165) · [Oordeel lezen en opslaan in de service](../../../translation-services-markdown/app/api/formula_review.py#L62)

### WB31-02 — Eigen glyphlezingen worden nog als modelantwoord gelabeld

Kies **Refused** en open een item met **one glyph, no model**. Direct erboven staat **Model answer (refused)**. Dit gaat om 25 afgewezen items in de zeven aanwezige sets. Voor zo'n eenheid zet de service de eigen glyphlezing in `answer`, met `row: null` en in de reviewset `one_glyph: true`. De Markdown-weergave toont diezelfde soort lezing ook onder **Model's answer**. De PR-tekst schrijft bovendien alle getoonde reviewitems toe aan het model. De sets bevatten 101 items die de gate rechtstreeks uit één glyph beoordeelde, waarvan 76 genomen.

Gebruik `one_glyph` voor het kopje van afgewezen glyphlezingen en geef de kolom in de Markdown-weergave een naam die ook eigen lezingen dekt. Beschrijf in de PR welke lezingen de review toont, inclusief de lezingen zonder model. [Kop en herkomst in Formula review](../../static/src/workflows/pdf-formula-review/index.js#L141) · [Kolom in PDF to Markdown](../../static/src/workflows/pdf-markdown/index.js#L94) · [Lezing van één glyph](../../../translation-services-markdown/app/pipelines/pdf/markdown/formulas/recognition.py#L80) · [PR 31](https://github.com/Bobcat/llm-workbench/pull/31)

## Gecontroleerd

- **WB31-01.** De offline controle bevestigde dat een laat detailantwoord van set A, een laat lijstantwoord van **Reload** en een laat oordeel uit set A de inmiddels gekozen set B ongemoeid laten. De P2 hierboven treedt op bij het herladen van dezelfde set.
- **WB31-02.** **Accepted LaTeX** beschrijft de aanvaarde notatie van de gate. **Taken by the gate** klopt met `formulas_taken`, ook wanneer de writer een inline getal als brontekst schrijft. Voor afgewezen modellezingen klopt **Model answer (refused)**. [Telling in Workbench](../../static/src/workflows/pdf-markdown/index.js#L255) · [Telling in report.json](../../../translation-services-markdown/app/pipelines/pdf/markdown/run.py#L84)
- **WB31-03 is opgelost.** De assertie controleert de letterlijke zichtbaarheid van de twee tags uit `raw`. De OK-regel en de README noemen die gevallen en de afwijkende tabelvorm. [Assertie](../../tests/browser/check_pdf_markdown_view.py#L206) · [OK-regel](../../tests/browser/check_pdf_markdown_view.py#L260) · [README](../../README.md#L448)

Ik heb de gewijzigde code offline in Node gecontroleerd met uitgestelde API-antwoorden. De gemelde browsercheck en pytest-suite zijn niet herhaald. De tabelrenderer valt buiten de wijzigingen in deze ronde. Er zijn geen serviceaanvragen gedaan.
