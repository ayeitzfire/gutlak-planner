```markdown
# Gutlak - Plánovač tréninků

Jednoduchá Node.js/Express aplikace pro označování dostupnosti členů týmu gutlak.
- Default heslo pro přihlášení: `gutlak` (můžete změnit přes env secret PASSWORD).
- Každou neděli v 20:00 (TIMEZONE) se vytvoří prázdný záznam pro další týden (node-cron).
- Data se ukládají do `data/availability.json` (persistentní volume na Fly).

Jak nasadit (automaticky)
- Použijte přiložený skript `deploy.sh` (vyžaduje gh CLI a flyctl přihlášení).

API
- POST /api/login { user, password } → { ok, user, token }
- GET /api/team
- GET /api/availability
- POST /api/availability { user, days[7] } (requires Authorization: Bearer <token>)
- POST /api/reset (manual reset)
```