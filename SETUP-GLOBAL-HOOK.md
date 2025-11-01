# Setting Up Global Git Hook (One-Time Setup)

Instead of installing the hook in each repository, you can set up a **global git hooks directory** that applies to ALL your repositories.

## Steps:

1. **Create a global hooks directory:**
   ```bash
   mkdir ~/.git-hooks
   # On Windows: mkdir %USERPROFILE%\.git-hooks
   ```

2. **Copy the check script to the global hooks directory:**
   ```bash
   # Copy scripts/check-git-config.js to ~/.git-hooks/pre-commit
   cp scripts/check-git-config.js ~/.git-hooks/pre-commit
   # On Windows:
   # copy scripts\check-git-config.js %USERPROFILE%\.git-hooks\pre-commit
   ```

3. **Make it executable (Linux/Mac):**
   ```bash
   chmod +x ~/.git-hooks/pre-commit
   ```

4. **Tell git to use this directory for ALL repos:**
   ```bash
   git config --global core.hooksPath ~/.git-hooks
   # On Windows:
   # git config --global core.hooksPath %USERPROFILE%\.git-hooks
   ```

5. **Verify it works:**
   ```bash
   git config --global core.hooksPath
   # Should show: ~/.git-hooks (or your path)
   ```

That's it! Now the hook will run automatically for ALL your git repositories.

## Windows Note:
On Windows, you might also need to create a `pre-commit.bat` file:
```batch
@echo off
node "%USERPROFILE%\.git-hooks\check-git-config.js" || exit /b 1
```

Or ensure Node.js is in your PATH and the `.js` file has proper shebang.

