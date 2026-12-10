# God of the Cataclysm — standalone app

The same game as the Claude artifact, running on its own in any browser, installable to a phone home screen.

## Play
1. Open the hosted page (or `index.html` from a local web server — e.g. `python3 -m http.server` in this folder).
2. Tap **⚙️ AI** (bottom left), pick a provider, paste your API key, tap **Test**, then **Save**.
   - **Grok (xAI)** is the default — make a key at console.x.ai.
   - Also works with Claude (Anthropic), OpenAI, OpenRouter, or a local AI (Ollama / LM Studio).
3. On a phone: browser menu → **Add to Home Screen** to install it like an app.

Your key stays in this browser only (localStorage) and is sent only to the provider you picked. You pay that provider for what you use. Saves are kept in this browser too.

## What's different from the Claude artifact
- AI comes from your own key instead of Claude.
- Cloud **Autopilot** is hidden (it needs Claude's scheduler). The in-game ▶ Play autoplay still works while the page is open.
- Voice narration uses the browser's built-in voices.
- No shared online tables between people yet; each device keeps its own games.

## Don't edit this folder
It is generated. Edit `app/` (the game) or `standalone-src/` (the AI connector), then run `books/build/build_standalone.py`.
