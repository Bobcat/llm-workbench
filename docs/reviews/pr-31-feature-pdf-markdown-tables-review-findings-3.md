CHANGES_REQUESTED

Beoordeeld `1efdf0f99af14d78c7cc498292976229b9d17fe5` tegen `be90575`. Eén onjuist herkomstlabel blokkeert de merge.

## P2

### WB31-02 — De oorspronkelijke lezing van een genomen glyph heet nog `model:`

Open **Taken** en kies een item met **one glyph, no model** waarvan `answer` afwijkt van `shown`. Het kopje **Accepted LaTeX** klopt. Onder de render staat de oorspronkelijke glyphlezing alsnog achter `model:`. De gebruiker ziet daardoor twee tegenstrijdige aanduidingen voor dezelfde lezing.

Ik telde 32 van deze items in de zeven aanwezige reviewsets en bevestigde de tekst in de workflow met een bestaand item, offline. De service haalt `answer` bij één glyph uit `_own_answer` en geeft dit door met `one_glyph: true`. Gebruik die herkomst ook bij de tweede tekstregel onder de render, bijvoorbeeld `glyph reading:` bij `one_glyph` en `model:` voor een modellezing. [Tekst onder de render](../../static/src/workflows/pdf-formula-review/index.js#L148) · [Lezing van één glyph](../../../translation-services-markdown/app/pipelines/pdf/markdown/formulas/recognition.py#L80) · [Velden in de reviewset](../../../translation-services-markdown/app/tools/formula_review/sets.py#L92)

## Gecontroleerd

- **WB31-01 is opgelost.** In de offline controle startte **Reload** de lijstaanvraag pas nadat het lopende oordeel was bevestigd. De herladen set kreeg de nieuwe score en het item verdween uit **Open**. Bij een afgewezen opslagpoging gingen zowel herladen als wisselen van set verder. `finally` geeft beide wachtende leesroutes vrij. Werkelijk hangende netwerkverbindingen zijn niet gemeten. [Wachtende leesroutes](../../static/src/workflows/pdf-formula-review/index.js#L85) · [Vrijgave in finally](../../static/src/workflows/pdf-formula-review/index.js#L190)
- De drie kopjes kloppen met `shown` en `one_glyph`. De kolom **Reading** dekt beide bronnen van `answer`. De PR-tekst noemt nu de eigen glyphlezing naast het modelantwoord. [Kopjes](../../static/src/workflows/pdf-formula-review/index.js#L148) · [Kolom](../../static/src/workflows/pdf-markdown/index.js#L97) · [PR 31](https://github.com/Bobcat/llm-workbench/pull/31)

De gerichte controle draaide in Node met uitgestelde API-antwoorden en bestaande reviewgegevens. De door de auteur gemelde browsercheck en pytest-suite zijn niet herhaald. Er zijn geen serviceaanvragen gedaan.
