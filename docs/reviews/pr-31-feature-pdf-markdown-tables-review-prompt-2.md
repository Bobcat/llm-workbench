# PR 31, PDF to Markdown: de weergave, de formulereview en de HTML-tabellen van de writer — review 2

Review [llm-workbench PR 31](https://github.com/Bobcat/llm-workbench/pull/31), branch
`feature/pdf-markdown-tables` tegen `main`. Ronde 1 vroeg om wijzigingen
(`docs/reviews/pr-31-feature-pdf-markdown-tables-review-findings-1.md`).

- **Wat je beoordeelt:** de fixes van ronde 1, commit
  `3d382a8f27ef792346e295d2caba3835e9be699f`:

  ```
  git diff 152b0b1 3d382a8
  ```

  `152b0b1` voegt alleen de bestanden van ronde 1 toe. De hele PR is
  `git diff 480bec8 3d382a8`.
- **Waar:** de worktree `/home/gunnar/projects/llm-workbench-markdown`. De werkmap is de
  doelcommit, op deze prompt na.
- Vermeld de volledige beoordeelde HEAD.

## Wat er veranderd is

| Bevinding | Wijziging | Bewijs |
|---|---|---|
| WB31-01: een laat antwoord toont de verkeerde set | De formulereview gooit een antwoord op een oudere `loadSets`/`loadSet` weg (generatieteller). `judge` werkt verdict en score bij van de set waarin het oordeel gegeven is, en tekent of springt alleen als die set nog in beeld is. Een fout van een oude set komt niet in de statusregel. | Een tijdelijke Playwright-controle in de kladmap, met de module van `bdbf3e7` en die van de werkmap, en vastgehouden antwoorden. Een laat antwoord van set 1 na de keuze van set 2: oud toont set 1 onder een keuzelijst op set 2, nieuw blijft bij set 2. Een laat oordeel uit set 1 na de keuze van set 2: oud zet de score van set 1 in set 2, nieuw niet. |
| WB31-02: het modelantwoord heet "Download" | Het kopje van de render is per soort "Accepted LaTeX" of "Model answer (refused)". De Markdown-weergave telt "taken by the gate", en de kolom heet "Accepted LaTeX". Het commentaar bovenin de formulereview zegt dat een genomen inline getal in de download brontekst blijft. In de PR-tekst gaat de review over de formules die de poort beoordeelde; de rest telt de score per reden. | dezelfde controle: een genomen en een afgewezen item tonen de twee kopjes |
| WB31-03: de browsercheck belooft meer dan hij meet | `raw` toetst ook dat `<img src=x onerror=alert(1)>` en `<script>alert(1)</script>` letterlijk als tekst zichtbaar blijven. De docstring, de OK-regel en de README noemen alleen de gemeten gevallen. | de browsercheck slaagt |

`pytest tests`: 230 geslaagd, 5 overgeslagen. De Playwright-controle van WB31-01 staat niet in
de repo; er komt geen vaste browsercheck voor de formulereview.

## Wat al gecontroleerd is (niet overdoen)

De tabel van ronde 1 geldt nog: de browsercheck, de vorm van de writer op de bank en een echte
tabel uit de instantie. Ook het oordeel van ronde 1 over de tabelregel, KaTeX `trust: false`,
DOMPurify en de generatie van de upload in de Markdown-weergave blijft staan.

**Regels:**
- Draai Python met `-B`.
- Herstart geen service, start geen modelserver, roep geen model aan en dien geen aanvraag in bij
  een instantie. Dat geldt ook voor de workbench op poort 8212: die draait al.
- Neem geen brontekst uit testsetdocumenten over.

Wijzig zelf alleen het bevindingenbestand, in één keer:

`/home/gunnar/projects/llm-workbench-markdown/docs/reviews/pr-31-feature-pdf-markdown-tables-review-findings-2.md`

Begin met `APPROVED` of `CHANGES_REQUESTED`. Geef bevindingen per ernst (P0 tot en met P3), elk
met een ID, het bestand met regel, de reproductie en het gevolg voor de gebruiker. Een
bevinding blokkeert alleen als:

- een fix van ronde 1 haar bevinding niet oplost, of een nieuwe fout in hetzelfde pad brengt;
- tekst uit de Markdown van de writer als HTML of script in de pagina komt;
- een kopje, telling of tekst iets anders zegt dan wat er staat of wat de download bevat;
- een test of check niet toetst wat haar naam of haar OK-regel zegt;
- de README of de PR-tekst iets zegt wat niet klopt.

Een verzonnen tegenvoorbeeld blokkeert niet. Noem het hoogstens als voorstel voor een benoemde
grens. Zet suggesties over de architectuur in een eigen sectie.

## Vragen

1. **WB31-01.** Laten `loadSets`, `loadSet` en `judge` elk antwoord alleen op zijn eigen set
   werken, ook als de reload-knop, de keuzelijst en een oordeel door elkaar lopen?
2. **WB31-02.** Kloppen de kopjes, de telling en de kolomnaam met `sets.py` en met de writer?
3. **WB31-03.** Toetst `raw` nu wat de OK-regel en de README zeggen?
4. **Merge.** Kan PR 31 naar `main`?
