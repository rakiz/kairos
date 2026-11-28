# engineMessages.test.ts

Covers `engineMessages.ts`: a share-count engine message maps to the `shares` field with its French
text; the ESPP payroll rule maps to its checkbox field with the quoted label; an unknown engine message
never leaks its English text and falls back to the generic French line.
