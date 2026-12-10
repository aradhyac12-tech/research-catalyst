# 2026-12-09 Promo code showed "already used" with uses left

Cause: `promoProblem()` (src/lib/domain/promo.ts) refused any person who already had one paid use of a code, even when the code had a Max uses limit (e.g. 20) and had not expired. The same account was told "You have already used this promo code" on its second use.

Fix: when a code has a Max uses limit, only that total applies. A code with no limit stays once per person.
Changed: src/lib/domain/promo.ts, promo.test.ts (new case), admin.tsx help text. No database change.
