# PR 31, PDF to Markdown: de weergave, de formulereview en de HTML-tabellen van de writer — review 1

Review [llm-workbench PR 31](https://github.com/Bobcat/llm-workbench/pull/31), branch
`feature/pdf-markdown-tables` tegen `main`.

- **Wat je beoordeelt:** commit `bdbf3e7c695752c6e20988634be5fad91eaf0274`, tegenover `main` op
  `480bec8ef2a7f09490ebdf2eac7164fbb71b97da`:

  ```
  git diff 480bec8 bdbf3e7
  ```

- **Commits:**
  - Zes van de weergave en de formulereview: `b540420`, `28ec3d1`, `12ec275`, `cde9322`,
    `5c58061` en `c0a383e`. Die zijn nog niet eerder extern gereviewd.
  - De tabellen: `7465cdd`.
  - Een README-zin: `bdbf3e7`.
- **Waar:** de worktree `/home/gunnar/projects/llm-workbench-markdown`. De werkmap is de
  doelcommit, op deze prompt na.
- Vermeld de volledige beoordeelde HEAD.

De weergave stuurt een PDF met tekstlaag naar de taak `pdf_to_markdown` van translation-services
en toont de Markdown naast de bron:
- markdown-it staat met `html` uit;
- de formules en het commentaar van de writer hebben eigen regels;
- KaTeX zet de formules;
- DOMPurify reinigt de uitvoer.

De tabelcommit hoort bij translation-services PR 243. Daar schrijft de writer een tabel als één
HTML-blok: `<table>`, één `<tr>` per regel, `</table>`. De vorm staat in
`packages/omnidoc/src/omnidoc/writers/markdown_table.py` van die repo, en het ontwerp in
`docs/markdown/pdf-to-markdown-tables-design.md` 5.6. Een blokregel neemt alleen die vorm aan
en bouwt elke cel opnieuw op. Elke andere HTML blijft tekst.

## Wat al gecontroleerd is (niet overdoen)

| Wat | Hoe | Uitkomst |
|---|---|---|
| De weergave in de browser | `tests/browser/check_pdf_markdown_view.py` (Playwright; de check beantwoordt translation-services zelf) | geslaagd, ook de nieuwe gevallen `table` en `foreign` |
| Tests | `pytest tests` | 230 geslaagd, 5 overgeslagen |
| De vorm van de writer op de bank | een interne review van PR 243, met een script op de 36 tabellen die op de bank een tabel worden | 36 gesloten HTML-blokken, geen lege regel of CR in een blok, 261 rijen, 1.206 cellen, geen oneven aantal `$` en geen losse `<` of `&` |
| Een echte tabel | de instantie van translation-services met alleen `table_second_model`, een openbaar artikel | 4 tabellen in de download, elk één gesloten HTML-blok |

**Regels:**
- Draai Python met `-B`.
- Herstart geen service, start geen modelserver, roep geen model aan en dien geen aanvraag in bij
  een instantie. Dat geldt ook voor de workbench op poort 8212: die draait al.
- Neem geen brontekst uit testsetdocumenten over.

Wijzig zelf alleen het bevindingenbestand, in één keer:

`/home/gunnar/projects/llm-workbench-markdown/docs/reviews/pr-31-feature-pdf-markdown-tables-review-findings-1.md`

Begin met `APPROVED` of `CHANGES_REQUESTED`. Geef bevindingen per ernst (P0 tot en met P3), elk
met een ID, het bestand met regel, de reproductie en het gevolg voor de gebruiker. Een
bevinding blokkeert alleen als:

- tekst uit de Markdown van de writer als HTML of script in de pagina komt;
- de weergave tekst van de writer verliest, verdubbelt of anders toont dan de writer haar
  schreef. Denk aan een escape, een formule, een koppeling of een regeleinde in een cel;
- een tabel in de vorm van de writer niet als tabel verschijnt;
- een late of oude aanvraag de weergave van een nieuwere overschrijft;
- een test of check niet toetst wat haar naam of haar OK-regel zegt;
- de README of de PR-tekst iets zegt wat niet klopt.

Een verzonnen tegenvoorbeeld blokkeert niet. Noem het hoogstens als voorstel voor een benoemde
grens. Zet suggesties over de architectuur in een eigen sectie. Zeg daar ook hoe goed deze
weergave het doel van OmniChat dient: een betrouwbare Markdown van een PDF, die je naast de
bron kunt controleren.

## Vragen

1. **Tabelregel.** Neemt `writerTable` precies de vorm van de writer aan en verder niets?
   Bouwt `cellHtml` elke cel juist op? Let op:
   - entiteiten;
   - `$…$` via KaTeX;
   - `<br>`;
   - `<a href>`, ook een `</a>` zonder opening;
   - commentaar;
   - de spans.
2. **Veiligheid.** Kan iets uit de Markdown langs markdown-it, de eigen regels of DOMPurify als
   werkende HTML in de pagina komen?
3. **Aanvragen.** Kloppen de volgorde en het pollen bij meerdere uploads?
4. **Formulereview.** Toont de review per formule wat `formulas.json` en `report.json` geven,
   naast de uitsnede?
5. **Merge.** Kan dit naar `main`? Dat kan ook vóór PR 243, want zonder tabellen in de Markdown
   doet de regel niets.
