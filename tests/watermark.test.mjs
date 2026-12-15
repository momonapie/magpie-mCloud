import assert from "node:assert/strict"
import test from "node:test"
import sharp from "sharp"

import { cropWatermarkStrip } from "../src/watermark.mjs"

async function sampleWithWatermark({ width = 200, height = 300 } = {}) {
  const watermarkBar = await sharp({
    create: { width: Math.round(width * 0.4), height: Math.round(height * 0.06), channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .png()
    .toBuffer()
  return sharp({ create: { width, height, channels: 3, background: { r: 30, g: 60, b: 120 } } })
    .composite([{ input: watermarkBar, left: Math.round(width * 0.55), top: Math.round(height * 0.94) }])
    .png()
    .toBuffer()
}

test("裁水印：白条消失，尺寸保持不变", async () => {
  const width = 200
  const height = 300
  const cropped = await cropWatermarkStrip({ buffer: await sampleWithWatermark({ width, height }), ratio: 0.07 })
  const metadata = await sharp(cropped).metadata()
  assert.equal(metadata.width, width)
  assert.equal(metadata.height, height)
  const { data } = await sharp(cropped).raw().toBuffer({ resolveWithObject: true })
  const pixelIndex = ((height - 4) * width + (width - 4)) * 3
  assert.ok(data[pixelIndex] < 120, `底部应回到背景色，实际红通道 ${data[pixelIndex]}`)
})

test("裁水印：比例越大裁得越多", async () => {
  const smallRatio = await cropWatermarkStrip({ buffer: await sampleWithWatermark(), ratio: 0.04 })
  const largeRatio = await cropWatermarkStrip({ buffer: await sampleWithWatermark(), ratio: 0.1 })
  assert.ok(largeRatio.length !== smallRatio.length)
})

test("裁水印：空图直接报错", async () => {
  await assert.rejects(() => cropWatermarkStrip({ buffer: Buffer.alloc(0) }), /没有图片可以裁/)
})