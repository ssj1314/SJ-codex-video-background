import fs from "node:fs/promises";
import path from "node:path";

const MIME_TYPES = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".avi": "video/x-msvideo",
};

export default () => ({
  async loadVideo(filePath) {
    const resolved = path.resolve(String(filePath || ""));
    const extension = path.extname(resolved).toLowerCase();
    const mimeType = MIME_TYPES[extension];
    if (!mimeType) throw new Error("不支持的视频格式");
    const buffer = await fs.readFile(resolved);
    return { data: buffer.toString("base64"), mimeType };
  },
});
