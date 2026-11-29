# FileRoles.tsx

Per-file classification of the E*TRADE import (§7.4 step 1): status as words (recognised slot(s), not recognised,
read error with kind and path), and the view selector (`Vue`) that forces the role of a file. The effective role
is the automatic one from `defaultRoles` unless the user chose one. An unknown file stays on "Non attribué".
