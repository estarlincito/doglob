#!/usr/bin/env node
/* eslint-disable no-plusplus */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable no-console */

import process from 'node:process';

import { doGlob } from './core/glob.js';

interface Options {
  patterns: string[];
  projectRoot?: string;
  ignores: string[];
  ignoreCase: boolean;
  gitignore: boolean;
  onlyFiles: boolean;
  dot: boolean;
  followSymlinks: boolean;
  json: boolean;
}

const DEFAULTS: Omit<Options, 'patterns'> = {
  dot: false,
  followSymlinks: false,
  gitignore: true,
  ignoreCase: false,
  ignores: [],
  json: false,
  onlyFiles: false,
};

const parseArgs = (): Options => {
  const args = process.argv.slice(2);
  const options: Options = { ...DEFAULTS, patterns: [] };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith('--')) {
      options.patterns.push(arg);
      continue;
    }

    const key = arg.slice(2);
    switch (key) {
      case 'project-root':
        options.projectRoot = args[++i];
        break;
      case 'ignore':
        options.ignores.push(args[++i]);
        break;
      case 'ignore-case':
        options.ignoreCase = true;
        break;
      case 'no-gitignore':
        options.gitignore = false;
        break;
      case 'only-files':
        options.onlyFiles = true;
        break;
      case 'dot':
        options.dot = true;
        break;
      case 'follow-symlinks':
        options.followSymlinks = true;
        break;
      case 'json':
        options.json = true;
        break;
      case 'help':
        printHelp();
        process.exit(0);
        break;
      default:
        console.error(`Unknown option: ${arg}`);
        printHelp();
        process.exit(1);
    }
  }

  return options;
};

const printHelp = () => {
  console.log(`
Usage: doGlob [options] <patterns...>

Options:
  --project-root <path>      Project root directory
  --ignore <pattern>         Pattern to ignore (can be used multiple times)
  --ignore-case              Ignore case
  --no-gitignore             Disable .gitignore usage
  --only-files               Only files, exclude directories
  --dot                      Include hidden files
  --follow-symlinks          Follow symbolic links
  --json                     Output in JSON format
  --help                     Show this help
`);
};

const main = async () => {
  const options = parseArgs();
  if (!options.patterns.length) {
    console.error('Error: At least one pattern is required');
    printHelp();
    process.exit(1);
  }

  try {
    const files = await doGlob(options.patterns, options);

    if (options.json) {
      console.log(JSON.stringify(files, null, 2));
    } else {
      files.forEach((f) => console.log(f));
    }
  } catch (err: any) {
    console.error('Error:', err.message);
    process.exit(1);
  }
};

// Handle Ctrl+C cleanly
process.on('SIGINT', () => {
  console.log('\nProcess interrupted');
  process.exit(0);
});

await main();
