# Git User Status Extension

A VS Code extension that displays the current git `user.name` in the status bar and validates git configuration before commits.

## Features

- Shows git user.name in status bar with color coding:
  - 🔵 Blue text for "BlankUsername32"
  - 🟣 Violet text for "GoAwayLoveStrike"
  - ⚠️ Warning background if email or SSH key doesn't match
- Auto-refreshes when git config changes
- Pre-commit hook validates username, email, and SSH key before commits

## Installation

1. Open the project in VS Code
2. Press `F5` to launch the extension in a new Extension Development Host window
3. The extension will be active in the new window

## Setting Up Git Hook (Choose One Method)

### Method 1: Install in Current Repository (Recommended for Testing)

**Easiest way - just run this in your terminal:**
```bash
npm run install-hook
```

Or use the extension command:
1. Press `Ctrl+Shift+P`
2. Type "Install Git Pre-commit Hook"
3. Select "Git User Status: Install Git Pre-commit Hook"

This installs the hook in the **current repository only**.

### Method 2: Global Hook (Apply to ALL Repositories)

If you want the hook to work in ALL your git repositories automatically:

**Windows PowerShell:**
```powershell
# 1. Create global hooks directory
mkdir $env:USERPROFILE\.git-hooks

# 2. Copy the check script
copy scripts\check-git-config.js $env:USERPROFILE\.git-hooks\pre-commit

# 3. Configure git to use this directory globally
git config --global core.hooksPath $env:USERPROFILE\.git-hooks
```

**Linux/Mac:**
```bash
# 1. Create global hooks directory
mkdir -p ~/.git-hooks

# 2. Copy the check script
cp scripts/check-git-config.js ~/.git-hooks/pre-commit
chmod +x ~/.git-hooks/pre-commit

# 3. Configure git to use this directory globally
git config --global core.hooksPath ~/.git-hooks
```

## What the Hook Does

When you try to commit, the hook checks:
- ✅ Git `user.name` is set
- ✅ Git `user.email` contains the username (e.g., `BlankUsername32@gmail.com`)
- ✅ SSH key matches the username (if using SSH)

If any check fails, the commit is **blocked** with an error message.

## Requirements

- VS Code version 1.70.0 or higher
- Node.js (for the git hook scripts)
- A workspace folder with git initialized

