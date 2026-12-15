# magpie-mCloud

把中国移动云盘「灵犀」AI 接进 magpie。

本仓库是 [baijiu666/magpie-mCloud](https://github.com/baijiu666/magpie-mCloud) 的 fork，从上游 `0.1.22` 分出来，加了图生图、水印裁剪和可调 prompt，见下面的 [Fork 说明](#fork-说明)。

## 功能

- **浏览器登录**：插件打开云盘登录页，你扫码或输入短信验证码登录。插件不保存密码。
- **模型跟随账号**：登录后从 `agent/list` 读取本号模型、上下文与倍率（`maxInputLength` / `tokenRatio`），`config/get` 补充图片与视频模型。`tokenRatio` 优先；当前个人账号它为 `null`，此时使用旧逆向表里的静态倍率。下拉里含 Qwen、DeepSeek、GLM、豆包、Kimi、九天，以及 Seedream / Wan 图片模型和 Seedance / HappyHorse / Wan 视频模型。
- **图片生成**：图片模型走 `/v1/images/generations`；视频模型只展示，不走聊天接口。
- **图片编辑（图生图）**：`/v1/images/edits` 收一张参考图，重绘时保留构图与人物。参考图先传进你的云盘，再以 `fileId` 挂给上游；上游用 `037` 指令出图。
- **水印裁剪**：上游 `037` 出图右下角固定盖「AI生成」。默认按图片高度裁掉底部 7%，再拉伸回原尺寸，换新链接返回；可关。
- **可调 prompt**：客户端没给 prompt 时用插件内置的封面 prompt，可用插件选项改写。
- **深度思考与联网搜索**：默认都开，不用配置。模型不支持思考时自动关掉。
- **工具调用**：模型可以调用客户端提供的工具，插件把动作转换成标准 `tool_calls`。
- **图片与文档**：可发截图、图片、PDF、Word 提问。
- **Token 额度**：有授予总量时画条（已用 / 总量，超支不截断）；只有余额时显示余额数字与有效期。

## 安装

```bash
magpie plugin add github:momonapie/magpie-MCloud
```

改代码调试时，把上一行的 `github:momonapie/magpie-MCloud` 换成你克隆下来的目录即可，保存后热重载。

## 使用

在 provider 列表里选择「移动云盘灵犀」，添加账号，用浏览器登录一次，然后直接对话。

### 插件选项

```bash
magpie plugin options magpie-mCloud '{
  "watermarkCrop": true,
  "watermarkCropRatio": 0.07,
  "imagePrompt": "把这张图重绘成干净清晰的视频封面插画，保留人物姿势、构图和主要配色，画面完整，不要文字、水印和边框"
}'
```

| 选项 | 默认值 | 作用 |
|---|---|---|
| `watermarkCrop` | `true` | `/v1/images/edits` 出图后裁掉「AI生成」水印 |
| `watermarkCropRatio` | `0.07` | 按图片高度的比例裁底部，裁完拉伸回原尺寸 |
| `imagePrompt` | 内置封面 prompt | 客户端没传 prompt 时用它 |
| `editPrefix` | `编辑这张图片：` | prompt 里没有图片指代时补的前缀 |
| `forcedPrefix` | `直接编辑这张图片并输出图片，不要解释：` | 上游误判成普通问答、没出图时的重试前缀 |

`/v1/images/edits` 兼容 multipart 与 JSON（`image` 可为 data URL 或 http 链接）。返回 `{created, data:[{url}]}`；客户端要 `b64_json` 时返回 base64。裁过水印的图会重新传回你的云盘，链接有效期 15 分钟。

登录需要 magpie 所在的这台机器安装 Chromium 内核浏览器。窗口开在这台机器上，不开在你看面板的那台电脑上。Windows、macOS、Linux 都支持。

支持 Chrome、Chrome Canary、Edge、Chromium、Brave、Vivaldi、Opera，以及 Windows 上的 360、QQ、搜狗、2345、猎豹、Maxthon、UC、夸克，另含 Yandex、Whale、Arc。Firefox 与 Safari 不走 Chrome DevTools Protocol，不能用这条登录路径。

- Windows：先查注册表 `App Paths`，再查 `Program Files`、`Program Files (x86)`、`LOCALAPPDATA`、`APPDATA` 和 `PATH`。
- macOS：查 `/Applications`、`~/Applications` 和 `PATH`。
- Linux：查 `/usr/bin`、`/opt`、Snap、Flatpak 和 `PATH`。magpie 若以服务运行、自己没有 `DISPLAY`，插件借用当前用户桌面会话的 `DISPLAY` 再打开窗口。

浏览器装在别处时，用 `MCLOUD_BROWSER_EXE` 指定可执行文件的完整路径。

## 自检

```bash
node --test
node tools/check.mjs
```

## Fork 说明

- **来源**：[baijiu666/magpie-mCloud](https://github.com/baijiu666/magpie-mCloud)，fork 起点 `0.1.22`（commit `6c4522a`）。
- **本 fork 的版本**：`0.1.23`，维护者 [momonapie](https://github.com/momonapie)。

相对上游的改动：

1. **图生图 `/v1/images/edits`**。参考图先传云盘换 `fileId`，再挂 `attachment` 调对话接口。实测发 `command:"002"` 时上游会走识图、只回文字；不传 command 时上游选 `037`（`instruction` + `image`）才出图，所以编辑路径不发 command。上游误判成普通问答时，自动加前缀重试一次。
2. **水印裁剪**。`037` 出图右下角固定盖「AI生成」，按图片高度比例裁掉底部（默认 `0.07`）再拉伸回原尺寸；裁完重新上传云盘，用 `/hcy/file/getDownloadUrl` 换新链接返回。开关与比例可配。
3. **内置可调 prompt**。客户端没传 prompt 时用 `imagePrompt`，生成接口不再直接返回 400。
4. **依赖新增 `sharp`**，用于裁剪与转码。
5. 新增 `tests/edits.test.mjs`、`tests/watermark.test.mjs`；错误码词表补 `no_image_returned`。

## License

[MIT](LICENSE)。本项目基于 [baijiu666/magpie-mCloud](https://github.com/baijiu666/magpie-mCloud)（同样为 MIT）修改，保留上游版权声明。
