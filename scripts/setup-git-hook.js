#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Get the .git directory
const gitDir = path.join(process.cwd(), '.git');
if (!fs.existsSync(gitDir)) {
  console.error('Error: Not a git repository');
  process.exit(1);
}

// Determine hooks directory (could be .git/hooks or a worktree)
let hooksDir = path.join(gitDir, 'hooks');
const gitDirContent = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
if (gitDirContent.startsWith('gitdir: ')) {
  // This is a worktree, hooks are in the main git dir
  const actualGitDir = gitDirContent.substring(8).trim();
  hooksDir = path.join(actualGitDir, 'hooks');
}

// Create hooks directory if it doesn't exist
if (!fs.existsSync(hooksDir)) {
  fs.mkdirSync(hooksDir, { recursive: true });
}

// Path to the check script - handle both relative and absolute paths
let scriptPath = path.join(__dirname, 'check-git-config.js');
// If running from extension, __dirname might point elsewhere, so try to find it
if (!fs.existsSync(scriptPath)) {
  // Try relative to current working directory
  const altPath = path.join(process.cwd(), 'scripts', 'check-git-config.js');
  if (fs.existsSync(altPath)) {
    scriptPath = altPath;
  }
}
const hookPath = path.join(hooksDir, 'pre-commit');

// Check if hook already exists
if (fs.existsSync(hookPath)) {
  const existingHook = fs.readFileSync(hookPath, 'utf8');
  if (existingHook.includes('check-git-config.js')) {
    console.log('✅ Git hook already installed');
    process.exit(0);
  } else {
    console.log('⚠️  Existing pre-commit hook found. Adding check to it...');
    // Append to existing hook
    const newHook = existingHook + '\n\n# Git config check\nnode "' + scriptPath + '" || exit 1\n';
    fs.writeFileSync(hookPath, newHook, { mode: 0o755 });
    console.log('✅ Added git config check to existing pre-commit hook');
    process.exit(0);
  }
}

// Create new hook
const hookContent = `#!/bin/sh
# Git config validation hook
node "${scriptPath}" || exit 1
`;

fs.writeFileSync(hookPath, hookContent, { mode: 0o755 });

// On Windows, also create a .bat file for Git Bash
if (process.platform === 'win32') {
  const batPath = path.join(hooksDir, 'pre-commit.bat');
  const batContent = `@echo off
node "${scriptPath}" || exit /b 1
`;
  fs.writeFileSync(batPath, batContent);
}

console.log('✅ Git pre-commit hook installed successfully!');
console.log(`   Hook location: ${hookPath}`);
console.log('   The hook will check git user.name, email, and SSH key before each commit.');

