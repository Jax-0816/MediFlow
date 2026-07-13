import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";

const source = path.resolve("content/skills");
const output = path.resolve("public/downloads");
fs.mkdirSync(output, { recursive: true });
if (fs.existsSync(source)) {
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (!entry.isDirectory() || !fs.existsSync(path.join(source, entry.name, "SKILL.md"))) continue;
    const zip = new AdmZip();
    zip.addLocalFolder(path.join(source, entry.name), entry.name);
    zip.writeZip(path.join(output, `${entry.name}.zip`));
  }
}
console.log(`已生成 Skill 下载包：${output}`);
