# PR 31, PDF to Markdown: de weergave, de formulereview en de HTML-tabellen van de writer — review 3

Review [llm-workbench PR 31](https://github.com/Bobcat/llm-workbench/pull/31), branch
`feature/pdf-markdown-tables` tegen `main`. Ronde 2 vroeg om twee wijzigingen
(`docs/reviews/pr-31-feature-pdf-markdown-tables-review-findings-2.md`). In die ronde was
WB31-03 al opgelost.

- **Wat je beoordeelt:** de fixes van ronde 2, commit
  `1efdf0f99af14d78c7cc498292976229b9d17fe5`:

  ```
  git diff be90575 1efdf0f
  ```

  `be90575` voegt alleen de bestanden van ronde 2 toe. De hele PR is
  `git diff 480bec8 1efdf0f`.
- **Waar:** de worktree `/home/gunnar/projects/llm-workbench-markdown`. De werkmap is de
  doelcommit, op deze prompt na.
- Vermeld de volledige beoordeelde HEAD.

## Wat er veranderd is

| Bevinding | Wijziging | Bewijs |
|---|---|---|
| WB31-01: Reload tijdens een oordeel houdt het oordeel uit beeld | `judge` zet een belofte `pending`, die afloopt als het opslaan klaar of mislukt is. `loadSets` wacht daarop vóór de lijst, `loadSet` vóór de set. Zo leest een herlading altijd na het opslaan. Tijdens het laden is `current` `null`, dus dan kan er geen nieuw oordeel beginnen. De generatiecheck voor een andere selectie blijft. | De tijdelijke Playwright-controle uit ronde 1 heeft er geval C bij: oordeel vastgehouden, Reload, oordeel losgelaten, en de service slaat het oordeel pas bij het loslaten op. Met de module van `3d382a8` staat het item daarna open met de oude score; met die van `1efdf0f` toont het item zijn oordeel en de nieuwe score. De gevallen A en B uit ronde 1 slagen met beide. |
| WB31-02: een eigen glyphlezing heet modelantwoord | Een afgewezen item met `one_glyph` krijgt het kopje "Glyph reading (refused)". Een ander afgewezen item houdt "Model answer (refused)", een genomen item "Accepted LaTeX". De kolom in de Markdown-weergave heet "Reading". Het commentaar bovenin de formulereview en de PR-tekst noemen beide lezingen. | dezelfde controle: een genomen item, een afgewezen modelantwoord en een afgewezen glyphlezing tonen de drie kopjes |

Browsercheck geslaagd. `pytest tests`: 230 geslaagd, 5 overgeslagen. De Playwright-controle
staat niet in de repo.

## Wat al gecontroleerd is (niet overdoen)

- WB31-03 (ronde 2: opgelost).
- De generatiecheck van ronde 1 voor een andere set: een laat detailantwoord, een laat
  lijstantwoord en een laat oordeel uit set A laten set B ongemoeid (ronde 2).
- "Accepted LaTeX", "taken by the gate" en "Model answer (refused)" voor afgewezen
  modellezingen (ronde 2).
- De tabelrenderer en de rest van de PR (ronde 1).

**Regels:**
- Draai Python met `-B`.
- Herstart geen service, start geen modelserver, roep geen model aan en dien geen aanvraag in bij
  een instantie. Dat geldt ook voor de workbench op poort 8212: die draait al.
- Neem geen brontekst uit testsetdocumenten over.

Wijzig zelf alleen het bevindingenbestand, in één keer:

`/home/gunnar/projects/llm-workbench-markdown/docs/reviews/pr-31-feature-pdf-markdown-tables-review-findings-3.md`

Begin met `APPROVED` of `CHANGES_REQUESTED`. Geef bevindingen per ernst (P0 tot en met P3), elk
met een ID, het bestand met regel, de reproductie en het gevolg voor de gebruiker. Een
bevinding blokkeert alleen als:

- een fix van ronde 2 haar bevinding niet oplost, of een nieuwe fout in hetzelfde pad brengt;
- een kopje, telling of tekst iets anders zegt dan wat er staat;
- de README of de PR-tekst iets zegt wat niet klopt.

Een verzonnen tegenvoorbeeld blokkeert niet. Noem het hoogstens als voorstel voor een benoemde
grens.

## Vragen

1. **WB31-01.** Leest een herlading van dezelfde set nu altijd na een lopend oordeel? Kan
   `pending` het laden ergens laten hangen, bijvoorbeeld als het opslaan mislukt?
2. **WB31-02.** Kloppen de drie kopjes en de kolomnaam met `one_glyph` en met wat de service in
   `answer` zet?
3. **Merge.** Kan PR 31 naar `main`?
