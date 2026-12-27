Thread Map adds a searchable directory above the Paseo composer. Open **Thread Map** to find a prompt by words in the question or reply. Select **Read** to see the exchange and its files without losing your place.

On desktop, selecting a prompt activates the matching tab in Paseo’s conversation navigator. The selected turn is highlighted when you open the directory. When the navigator is unavailable or the match is ambiguous, the plugin shows the exchange in the popover. This integration depends on the desktop interface and may need updating after a Paseo release.

On Android, tap a prompt to scroll the original chat. The plugin uses a zero-height chat footer to find the current React Native list through React’s internal instance handle. It matches the timeline epoch and sequence, requests older pages as needed and checks the visible range. This depends on the app’s internal view structure and can break after an update. Tested on Android with Paseo 0.22.4. iOS is unverified.

**Outputs** lists file writes, edits, recognizable shell outputs and links from replies. Select a path to open it in Paseo or an HTTP link to open it externally. Entries are inferred from conversation history. They may include references, omit files made by scripts or point to files that have moved.

Requires Paseo 0.21.1 or later. No separate account, token or setup is needed. The plugin reads the current conversation, including tool details, from the connected Paseo host when opened or refreshed. The host builds the directory in memory. The app caches up to four recent directories, including replies and file references, in memory. It has no analytics and sends no conversation data to third parties. Opening an external link contacts its destination.
