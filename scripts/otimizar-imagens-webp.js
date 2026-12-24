const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['.git', 'node_modules', '.netlify']);
const EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.jfif']);
const converted = [];
const skipped = [];

async function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      // Preserve source files: WebP is generated alongside each original.
      const output = full.replace(/\.(png|jpe?g|jfif)$/i, '.webp');
      try {
        const stat = fs.statSync(full);
        if (stat.size < 100) { skipped.push({ file: full, reason: 'arquivo muito pequeno/inválido' }); continue; }
        await sharp(full, { failOn: 'none' }).rotate().webp({ quality: 82, effort: 5, alphaQuality: 90 }).toFile(output);
        converted.push({ file: full, output, before: stat.size, after: fs.statSync(output).size });
      } catch (error) {
        skipped.push({ file: full, reason: error.message });
      }
    }
  }
}

(async () => {
  await walk(ROOT);
  const totalBefore = converted.reduce((n, x) => n + x.before, 0);
  const totalAfter = converted.reduce((n, x) => n + x.after, 0);
  fs.writeFileSync('webp-conversion-report.json', JSON.stringify({
    generatedAt: new Date().toISOString(),
    converted: converted.length,
    skipped: skipped.length,
    bytesBefore: totalBefore,
    bytesAfter: totalAfter,
    savedBytes: totalBefore - totalAfter,
    files: converted,
    skippedFiles: skipped
  }, null, 2));
  console.log('WebP gerados:', converted.length);
  console.log('Arquivos ignorados:', skipped.length);
  console.log('Tamanho original:', (totalBefore / 1024 / 1024).toFixed(2), 'MB');
  console.log('Tamanho WebP:', (totalAfter / 1024 / 1024).toFixed(2), 'MB');
  console.log('Economia:', ((totalBefore - totalAfter) / 1024 / 1024).toFixed(2), 'MB');
})().catch(error => { console.error(error); process.exit(1); });
