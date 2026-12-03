Torgram Main GUI

Files:
  main/index.html
  main/main.css
  main/main.js

UI notes:
- Telegram-inspired chat list with the Torgram title retained.
- Removed the hamburger menu and search controls.
- The + button opens one public-key dialog for every peer type.
- The dialog does not mention onion addresses or expose network-routing details.
- The remote peer metadata determines whether the peer is a group, channel, bot, or user.

Frontend integration:
- Listen for the document event "torgram:action".
- For action "resolve-public-key", resolve/connect using data.publicKey and retrieve peer metadata.
- On success call TorgramMain.onPeerResolved(metadata).
- On failure call TorgramMain.onPeerResolveError(message).
- Populate existing conversations with TorgramMain.setChats(array).

Expected metadata fields include type, name, publicKey, and optionally preview/time.
Do not pass private identity material to the WebView.
