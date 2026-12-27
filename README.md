# Thread Map · 对话目录

Find a turn in a long Paseo conversation, jump back to it, or open a file from the reply.

在 Paseo 输入框上方打开「对话目录」，按提问或回复搜索。点击提问跳回原对话，点「回看」在浮层里阅读，点「产物」查找文件和链接。

<img src="assets/turns.png" width="390" alt="Searchable prompt directory with the current turn highlighted"> <img src="assets/outputs.png" width="390" alt="Files grouped in the Outputs view">

The screenshots show the plugin component rendered with sample data.

## Install from GitHub

```sh
paseo plugin add git:howoneai/paseo-thread-map
```

Approve the plugin in the app after reviewing the code. Open an existing conversation and select **Thread Map** above the composer. Use **Reload** to include new messages.

See [usage, permissions and limitations](OVERVIEW.md). Desktop navigation uses the existing accessible turn tabs. Android navigation was tested with Paseo 0.22.4 in an emulator. It uses the native chat list and loads earlier pages when needed. If navigation is unavailable, the turn opens in Read. iOS has not been verified. Files and links are suggestions from the timeline. Check the path or destination before opening.

Android 已在 Paseo 0.22.4 模拟器验证，iOS 尚未验证。桌面跳转依赖 Paseo 当前可用的消息导航。无法可靠匹配时，插件会在浮层中显示该轮对话。产物来自对话中的记录，可能包含引用的文件，也可能遗漏脚本生成的文件。插件只在内存中暂存近期目录和回复，不会自动访问回复中的链接。

## Development

Use Node.js 22 and npm. The plugin uses host libraries at runtime.

```sh
npm ci --legacy-peer-deps --ignore-scripts
npm run typecheck
npm test
```
