import assert from "node:assert/strict"
import test, { after } from "node:test"
import sharp from "sharp"

import { basicToken, startFakeUpstream } from "./helpers/fake-upstream.mjs"

const TOKEN = basicToken({ phone: "13800138000", secret: "edits0001" })
const fakeUpstream = await startFakeUpstream()
after(() => fakeUpstream.close())
process.env.MCLOUD_AI_BASE = fakeUpstream.url
process.env.MCLOUD_USER_BASE = fakeUpstream.url
process.env.MCLOUD_PERSONAL_BASE = fakeUpstream.url

const { LingxiPlugin } = await import("../index.mjs")

function answerWithEditedImage() {
  fakeUpstream.setChatHandler((_requestBody, _requestObject, responseObject) => {
    responseObject.writeHead(200, { "content-type": "text/event-stream; charset=utf-8" })
    responseObject.write(
      `data: ${JSON.stringify({
        success: true,
        data: {
          sessionId: "s-edit-1",
          outputCommand: { command: "037" },
          flowResult: {
            index: 1,
            resultType: 4,
            fileList: [{ fileId: "f-edited-1", name: "edited.jpg", category: "image", content: "https://example.test/edited.jpg" }],
          },
        },
      })}\n\n`,
    )
    responseObject.end()
  })
}

async function callEdits(pluginOptions, { prompt = "", withImage = true } = {}) {
  const plugin = await LingxiPlugin({}, pluginOptions)
  const loader = await plugin.auth.loader(async () => TOKEN)
  const form = new FormData()
  if (prompt) form.set("prompt", prompt)
  form.set("n", "1")
  if (withImage) {
    const referencePng = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 200, g: 20, b: 20 } } })
      .png()
      .toBuffer()
    form.set("image", new Blob([referencePng], { type: "image/png" }), "ref.png")
  }
  const request = new Request("https://gateway.test/v1/images/edits", { method: "POST", body: form })
  return loader.fetch(request, { method: "POST" })
}

test("图生图：参考图先上传，再把 fileId 挂到附件上", async () => {
  answerWithEditedImage()
  const response = await callEdits({ watermarkCrop: false }, { prompt: "把这张图改成油画风格" })
  const payload = await response.json()
  assert.equal(response.status, 200)
  assert.equal(payload.data[0].url, "https://example.test/edited.jpg")
  const editRequest = fakeUpstream.chats().at(-1)
  assert.equal(editRequest.body.dialogueInput.command, undefined)
  assert.equal(editRequest.body.dialogueInput.attachment.attachmentTypeList[0], 3)
  assert.equal(editRequest.body.dialogueInput.attachment.fileList[0].fileId, "f-test-1")
  assert.equal(editRequest.body.dialogueInput.dialogue, "把这张图改成油画风格")
})

test("图生图：没有 prompt 时用插件内置 prompt", async () => {
  answerWithEditedImage()
  const response = await callEdits({ watermarkCrop: false })
  assert.equal(response.status, 200)
  const editRequest = fakeUpstream.chats().at(-1)
  assert.match(editRequest.body.dialogueInput.dialogue, /封面/)
})

test("图生图：prompt 里没有图片指代时补上前缀", async () => {
  answerWithEditedImage()
  const response = await callEdits({ watermarkCrop: false }, { prompt: "改成赛博朋克风格" })
  assert.equal(response.status, 200)
  const editRequest = fakeUpstream.chats().at(-1)
  assert.equal(editRequest.body.dialogueInput.dialogue, "编辑这张图片：改成赛博朋克风格")
})

test("图生图：没有参考图返回 400", async () => {
  const response = await callEdits({ watermarkCrop: false }, { prompt: "改一下", withImage: false })
  const payload = await response.json()
  assert.equal(response.status, 400)
  assert.match(payload.error.message, /参考图/)
})

test("图生图：上游只回文字时返回 502", async () => {
  fakeUpstream.setChatHandler((_requestBody, _requestObject, responseObject) => {
    responseObject.writeHead(200, { "content-type": "text/event-stream; charset=utf-8" })
    responseObject.write(
      `data: ${JSON.stringify({ success: true, data: { outputCommand: { command: "000" }, flowResult: { outContent: "这张图可以改成油画" } } })}\n\n`,
    )
    responseObject.end()
  })
  const response = await callEdits({ watermarkCrop: false }, { prompt: "把这张图改成油画风格" })
  const payload = await response.json()
  assert.equal(response.status, 502)
  assert.match(payload.error.message, /037|000|没有按图生图/)
})