# CLAUDE.md

Core is a game engine that the games in `games/` are built from. Whenever you need to know more, load the `prime-directive` skill.

When a plugin is named, read all of `plugins/<plugin>/README.md` before anything else, and don't open any game unless the README sends you there.

To open a game, load `good-webviews` and give its `webview.mjs` the game's `dev.html`. It waits by itself until the page says it has loaded or failed, and why, and opens no window. Never guess a wait, never set a timeout, never open a Chrome window, and open one or two games at a time.

Never call the user by name, anywhere: replies, skills, docs, comments, commits, journals. Always say "the user", with they/them/their.
