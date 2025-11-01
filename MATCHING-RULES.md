# Git Config Matching Rules

The pre-commit hook checks that **ALL THREE** of these match:

## 1. Email Match ✅
**Rule:** The email address must **contain** the username (case-insensitive)

**Examples:**
- ✅ `BlankUsername32` matches `BlankUsername32@gmail.com`
- ✅ `Blank.Username32` matches `Blank.Username32@gmail.com` (dots are fine)
- ✅ `GoAwayLoveStrike` matches `GoAwayLoveStrike@gmail.com`
- ❌ `BlankUsername32` does NOT match `someone@gmail.com`
- ❌ `GoAwayLoveStrike` does NOT match `work@company.com`

## 2. SSH Key Match ✅
**Rule:** The SSH key filename must match the username pattern

**Matching Logic:**
- If SSH key contains `"personal"` → username must contain `"blank"` or `"username"`
- If SSH key contains `"work"` → username must contain `"goaway"` or `"lovestrike"`
- Otherwise: tries to match parts of username with parts of key filename

**Examples:**
- ✅ `BlankUsername32` + key `id_ed25519_personal` = MATCH (key has "personal", username has "blank")
- ✅ `GoAwayLoveStrike` + key `id_ed25519_work` = MATCH (key has "work", username has "goaway")
- ❌ `BlankUsername32` + key `id_ed25519_work` = NO MATCH
- ❌ `GoAwayLoveStrike` + key `id_ed25519_personal` = NO MATCH

**Note:** SSH check only runs if:
- Git remote uses SSH (starts with `git@` or `ssh://`)
- SSH host is found in `~/.ssh/config`
- SSH host has an `IdentityFile` configured

## 3. All Three Must Match
The hook will **BLOCK** the commit if:
- ❌ Email doesn't contain the username, OR
- ❌ SSH key doesn't match the username (when SSH is being used)

## Your Current Config
```
user.name: Blank.Username32
user.email: Blank.Username32@gmail.com
SSH host: blank
SSH key: id_ed25519_personal
```

**Result:** ✅ All checks pass! The dots in "Blank.Username32" are handled correctly.

## Potential Issues

**If the hook is failing unexpectedly:**
1. Check your actual git config: `git config user.name` and `git config user.email`
2. Check your SSH config: `cat ~/.ssh/config` (Windows: `type %USERPROFILE%\.ssh\config`)
3. Check your git remote: `git remote get-url origin`
4. Run the check manually: `node scripts/check-git-config.js`

