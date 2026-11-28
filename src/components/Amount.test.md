# Amount.test.tsx

Covers `Amount.tsx`: the rendered span carries `tabular`; a number is formatted fr-FR with a narrow
no-break space before the unit (`255 500 €`); a percentage passed already scaled shows one decimal
(`22,1 %`); an `iso` date renders as dd/mm/yyyy in tabular figures.
