# PR 31, PDF to Markdown: de weergave, de formulereview en de HTML-tabellen van de writer — review 4

Review [llm-workbench PR 31](https://github.com/Bobcat/llm-workbench/pull/31), branch
`feature/pdf-markdown-tables` tegen `main`. Ronde 3 vroeg om één wijziging
(`docs/reviews/pr-31-feature-pdf-markdown-tables-review-findings-3.md`). In die ronde was
WB31-01 al opgelost.

- **Wat je beoordeelt:** de fix van ronde 3, commit
  `51d5b1b64c11877a66f9fcc77c9764e674ceecdd`:

  ```
  git diff fd56aa0 51d5b1b
  ```

  `fd56aa0` voegt alleen de bestanden van ronde 3 toe. De hele PR is
  `git diff 480bec8 51d5b1b`.
- **Waar:** de worktree `/home/gunnar/projects/llm-workbench-markdown`. De werkmap is de
  doelcommit, op deze prompt na.
- Vermeld de volledige beoordeelde HEAD.

## Wat er veranderd is

| Bevinding | Wijziging | Bewijs |
|---|---|---|
| WB31-02: de oorspronkelijke lezing van een genomen glyph heet `model:` | De tweede regel onder de render, bij een genomen item waarvan `answer` afwijkt van `shown`, begint met `glyph reading:` bij `one_glyph` en anders met `model:`. Eén regel in `static/src/workflows/pdf-formula-review/index.js`. | De tijdelijke Playwright-controle heeft er een genomen glyph en een genomen modellezing bij, allebei met een `answer` die afwijkt. Ze tonen `glyph reading: …` en `model: …`. De eerdere gevallen slagen ook. |

Browsercheck geslaagd. `pytest tests`: 230 geslaagd, 5 overgeslagen.

## Wat al gecontroleerd is (niet overdoen)

- WB31-01, WB31-03, de drie kopjes en de kolom **Reading** (rondes 2 en 3).
- De tabelrenderer en de rest van de PR (ronde 1).

**Regels:**
- Draai Python met `-B`.
- Herstart geen service, start geen modelserver, roep geen model aan en dien geen aanvraag in bij
  een instantie. Dat geldt ook voor de workbench op poort 8212: die draait al.
- Neem geen brontekst uit testsetdocumenten over.

Wijzig zelf alleen het bevindingenbestand, in één keer:

`/home/gunnar/projects/llm-workbench-markdown/docs/reviews/pr-31-feature-pdf-markdown-tables-review-findings-4.md`

Begin met `APPROVED` of `CHANGES_REQUESTED`. Geef bevindingen per ernst (P0 tot en met P3), elk
met een ID, het bestand met regel, de reproductie en het gevolg voor de gebruiker. Een
bevinding blokkeert alleen als de fix haar bevinding niet oplost of een nieuwe fout in hetzelfde
pad brengt. Of als een ander herkomstlabel in de formulereview nog een glyphlezing aan het model
toeschrijft.

## Vragen

1. **WB31-02.** Noemt de formulereview nu op elke plek de herkomst van een lezing juist?
2. **Merge.** Kan PR 31 naar `main`?
