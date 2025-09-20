import fs from 'node:fs/promises';
import path from 'node:path';

import type { Options } from './glob.js';

export const getAllFiles = async (options: Options = {}): Promise<string[]> => {
  const projectRoot = options.projectRoot ?? path.resolve(process.cwd());
  const dot = options.dot ?? false;
  const followSymlinks = options.followSymlinks ?? false;
  const gitignore = options.gitignore ?? false;
  const onlyFiles = options.onlyFiles ?? true;
  const ignoreCase = options.ignoreCase ?? false;

  let basenameIgnores = new Set([
    ...(options.ignores ?? []),
    'node_modules',
    '.git',
    '.DS_Store',
  ]);

  if (ignoreCase) {
    const lowerSet = new Set<string>();
    basenameIgnores.forEach((ignore) => lowerSet.add(ignore.toLowerCase()));
    basenameIgnores.clear(); // Not necessary, but for clarity
    basenameIgnores = lowerSet;
  }

  return traverse(
    projectRoot,
    options,
    projectRoot,
    dot,
    followSymlinks,
    gitignore,
    onlyFiles,
    ignoreCase,
    basenameIgnores,
    [],
  );
};

async function traverse(
  dir: string,
  options: Options,
  projectRoot: string,
  dot: boolean,
  followSymlinks: boolean,
  gitignore: boolean,
  onlyFiles: boolean,
  ignoreCase: boolean,
  basenameIgnores: Set<string>,
  ignorePatterns: string[],
): Promise<string[]> {
  const localIgnorePatterns = [...ignorePatterns];

  if (gitignore) {
    const gitignorePath = path.join(dir, '.gitignore');
    try {
      const content = await fs.readFile(gitignorePath, 'utf8');
      const patterns = content
        .split('\n')
        .map((line) => line.trim())
        .filter(
          (line) => line && !line.startsWith('#') && !line.startsWith('!'),
        );

      const relDir = path.relative(projectRoot, dir).replace(/\\/g, '/');
      patterns.forEach((p) => {
        const pat = p.startsWith('/') ? p.slice(1) : p;
        const globalPat = path.posix.join(relDir, pat);
        localIgnorePatterns.push(globalPat);
      });
    } catch {
      // No .gitignore, ignore
    }
  }

  const entries = await fs.readdir(dir, { withFileTypes: true });

  const subPromises = entries.map(async (entry) => {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(projectRoot, fullPath).replace(/\\/g, '/');

    let entryName = entry.name;
    if (ignoreCase) entryName = entryName.toLowerCase();

    if (basenameIgnores.has(entryName)) return [];
    if (!dot && entry.name.startsWith('.')) return [];

    let isIgnored = false;
    if (gitignore && localIgnorePatterns.length > 0) {
      isIgnored = localIgnorePatterns.some((pat) => {
        let checkRel = relPath;
        let checkPat = pat;
        if (ignoreCase) {
          checkRel = checkRel.toLowerCase();
          checkPat = checkPat.toLowerCase();
        }
        return path.matchesGlob(checkRel, checkPat);
      });
    }
    if (isIgnored) return [];

    if (entry.isSymbolicLink()) {
      if (!followSymlinks) return [];
      try {
        const targetStat = await fs.stat(fullPath); // Follows symlink
        if (targetStat.isDirectory()) {
          const subFiles = await traverse(
            fullPath,
            options,
            projectRoot,
            dot,
            followSymlinks,
            gitignore,
            onlyFiles,
            ignoreCase,
            basenameIgnores,
            localIgnorePatterns,
          );
          const result = [...subFiles];
          if (!onlyFiles) result.push(fullPath);
          return result;
        }
        return [fullPath];
      } catch {
        return []; // Broken symlink, skip
      }
    } else if (entry.isDirectory()) {
      const subFiles = await traverse(
        fullPath,
        options,
        projectRoot,
        dot,
        followSymlinks,
        gitignore,
        onlyFiles,
        ignoreCase,
        basenameIgnores,
        localIgnorePatterns,
      );
      const result = [...subFiles];
      if (!onlyFiles) result.push(fullPath);
      return result;
    } else if (entry.isFile()) {
      return [fullPath];
    }

    return []; // Skip other types (FIFO, etc.)
  });

  const subResults = await Promise.all(subPromises);

  return subResults.flat();
}
