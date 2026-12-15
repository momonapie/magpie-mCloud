import { AI_BASE, UpstreamError, h5Version, localIso, requestHeaders, sourceChannel } from "./api.mjs"
import { errorFromResponse } from "./chat.mjs"
import { CODES } from "./errors.mjs"
import { readSse } from "./protocol.mjs"

export const EDIT_COMMAND = "037"

function editRequestBody({ userId, prompt, attachment, sessionId }) {
  return {
    userId,
    sessionId: sessionId || "",
    applicationType: "chat",
    applicationId: "",
    sourceChannel: sourceChannel(),
    dialogueInput: {
      dialogue: prompt,
      prompt: "",
      inputTime: localIso(),
      enableForceLlm: false,
      enableForceNetworkSearch: false,
      enableModelThinking: false,
      enableAllNetworkSearch: false,
      enableKnowledgeAndNetworkSearch: false,
      enableRegenerate: false,
      versionInfo: { h5Version: h5Version() },
      extInfo: "{}",
      sortInfo: {},
      toolSetting: { imageToolSetting: { enableLlmDescribe: true } },
      attachment,
    },
  }
}

export async function editImage({ authorization, userId, prompt, attachment, sessionId, fetchImpl = fetch, signal } = {}) {
  const requestBody = editRequestBody({ userId, prompt, attachment, sessionId })
  const upstreamResponse = await fetchImpl(`${AI_BASE}/api/outer/assistant/chat/v2/add`, {
    method: "POST",
    headers: requestHeaders({ authorization, version: "v1", accept: "text/event-stream" }),
    body: JSON.stringify(requestBody),
    signal,
  })
  const contentType = upstreamResponse.headers.get("content-type") || ""
  if (!upstreamResponse.ok || contentType.includes("application/json")) throw await errorFromResponse(upstreamResponse)

  const images = []
  let streamError = null
  let resolvedSessionId = sessionId || ""
  let command = ""
  let spokenText = ""
  await readSse(upstreamResponse.body, (payload) => {
    let frame = null
    try {
      frame = JSON.parse(payload)
    } catch {
      return
    }
    const frameData = frame?.data || {}
    if (frameData.sessionId) resolvedSessionId = frameData.sessionId
    if (frameData.outputCommand?.command) command = String(frameData.outputCommand.command)
    if (frame?.success === false) {
      streamError = new UpstreamError(String(frame.message || frame.msg || "图片编辑失败"), {
        code: String(frame.code || ""),
        body: payload.slice(0, 2000),
      })
      return
    }
    const flowResult = frameData.flowResult || {}
    if (flowResult.errorCode && flowResult.errorCode !== "0000") {
      streamError = new UpstreamError(String(flowResult.errorMessage || "图片编辑失败"), {
        status: 502,
        code: String(flowResult.errorCode),
        body: payload.slice(0, 2000),
      })
      return
    }
    if (flowResult.outContent) spokenText += String(flowResult.outContent)
    for (const fileItem of Array.isArray(flowResult.fileList) ? flowResult.fileList : []) {
      if (!fileItem?.content || (fileItem.category && fileItem.category !== "image")) continue
      if (images.some((existingImage) => existingImage.url === fileItem.content)) continue
      images.push({ url: fileItem.content, fileId: fileItem.fileId || "", name: fileItem.name || "" })
    }
  })
  if (streamError) throw streamError
  if (!images.length) {
    const commandText = command ? `上游选中指令 ${command}` : "上游没有给出指令"
    throw new UpstreamError(`${commandText}，没有按图生图返回图片${spokenText ? `：${spokenText.slice(0, 80)}` : ""}`, {
      status: 502,
      code: CODES.noImageReturned,
    })
  }
  return { created: Math.floor(Date.now() / 1000), data: images, sessionId: resolvedSessionId, command }
}

export async function editImageWithFallback({ prompt, forcedPrefix = "直接编辑这张图片并输出图片，不要解释：", ...rest } = {}) {
  try {
    return await editImage({ prompt, ...rest })
  } catch (firstError) {
    if (firstError?.code !== CODES.noImageReturned) throw firstError
    return editImage({ prompt: `${forcedPrefix}${prompt}`, ...rest })
  }
}
