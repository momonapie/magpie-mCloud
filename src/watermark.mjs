import sharp from "sharp"

const LOWEST_STRIP_PIXELS = 8
const LOWEST_KEPT_PIXELS = 16

export async function cropWatermarkStrip({ buffer, ratio = 0.07 } = {}) {
  if (!buffer?.length) throw new Error("没有图片可以裁")
  const metadata = await sharp(buffer).metadata()
  const width = Number(metadata.width) || 0
  const height = Number(metadata.height) || 0
  if (!width || !height) throw new Error("读不出图片尺寸，裁不了水印")
  const requestedStrip = Math.round(height * (Number(ratio) > 0 ? Number(ratio) : 0.07))
  const stripHeight = Math.min(Math.max(requestedStrip, LOWEST_STRIP_PIXELS), Math.floor(height / 3))
  const keptHeight = height - stripHeight
  if (keptHeight < LOWEST_KEPT_PIXELS) throw new Error("图片太矮，裁掉水印后剩不下内容")
  return sharp(buffer)
    .extract({ left: 0, top: 0, width, height: keptHeight })
    .resize({ width, height, fit: "fill" })
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer()
}