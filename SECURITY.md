# Security

Zygos is a static site (GitHub Pages) with optional accounts on Supabase.

- **No secrets in the code.** API keys (CryptoPanic, Alpha Vantage, SEC contact, Gemini) live in GitHub Actions secrets or Supabase Edge Function secrets. The Supabase URL and publishable key in the page are public by design.
- **Accounts:** every table has row-level security; a signed-in user can read and change only their own row, and visitors who are not signed in can read nothing. Saved settings are capped at 100 KB per user.
- **AI help:** only signed-in users can ask; 15 questions per user per day and 300 per day for the whole site. The AI key never reaches the browser.
- **Page safety:** text from outside sources (news, coin data, AI answers) is inserted as plain text, never as HTML, and links must start with `http(s)://`.

## Reporting a problem

Please report security issues privately through GitHub: **Security → Report a vulnerability** on this repository, not in a public issue.
