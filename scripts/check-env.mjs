import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const manifestPath = path.join(root, 'scripts/env-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const documented = new Set(manifest.variables);

const ignoredDirectories = new Set([
  'node_modules',
  'generated',
  '.git',
  'dist',
  'coverage',
]);

const files = [];

function collectFiles(directory) {
  if (!fs.existsSync(directory)) return;

  for (const entry of fs.readdirSync(directory, {
    withFileTypes: true,
  })) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) {
        collectFiles(fullPath);
      }
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      files.push(fullPath);
    }
  }
}

collectFiles(path.join(root, 'src'));

const prismaConfig = path.join(root, 'prisma.config.ts');
if (fs.existsSync(prismaConfig)) files.push(prismaConfig);

const patterns = [
  /process\.env\.([A-Za-z_][A-Za-z0-9_]*)/g,
  /process\.env\[['"]([^'"]+)['"]\]/g,
  /(?:this\.)?(?:config|configService)\s*\.\s*get(?:OrThrow)?(?:\s*<[^>]+>)?\s*\(\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]/g,
  /\bflag\s*\(\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]/g,
  /\benv\s*\(\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]/g,
];

const found = new Map();

for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');

  for (const pattern of patterns) {
    pattern.lastIndex = 0;

    for (const match of source.matchAll(pattern)) {
      const name = match[1];
      if (!found.has(name)) found.set(name, []);
      found.get(name).push(path.relative(root, file));
    }
  }
}

const undocumented = [...found.keys()]
  .filter((name) => !documented.has(name))
  .sort();

console.log(`Environment variables found in source: ${found.size}`);
console.log(`Variables documented in manifest: ${documented.size}`);

if (undocumented.length > 0) {
  console.error('\nUndocumented environment variables:');

  for (const name of undocumented) {
    const locations = [...new Set(found.get(name))].join(', ');
    console.error(`  ${name} (${locations})`);
  }

  console.error(
    '\nAdd these names to scripts/env-manifest.json ' +
      'after reviewing their purpose.',
  );

  process.exitCode = 1;
} else {
  console.log('\nEnvironment-variable audit passed.');
}
