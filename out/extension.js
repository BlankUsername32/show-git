"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = require("vscode");
const child_process_1 = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");
function activate(context) {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    item.command = "gitUserStatus.refresh";
    context.subscriptions.push(item);
    let configWatcher;
    function setupWatcher(cwd) {
        // Dispose existing watcher if any
        if (configWatcher) {
            configWatcher.dispose();
        }
        // Watch the local .git/config file
        const gitConfigPath = path.join(cwd, '.git', 'config');
        const gitConfigUri = vscode.Uri.file(gitConfigPath);
        // Check if .git/config exists
        if (fs.existsSync(gitConfigPath)) {
            configWatcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.workspace.getWorkspaceFolder(vscode.Uri.file(cwd)), '.git/config'));
            configWatcher.onDidChange(() => {
                // Debounce rapid changes
                setTimeout(() => updateStatusBar(), 500);
            });
            configWatcher.onDidCreate(() => {
                updateStatusBar();
            });
            context.subscriptions.push(configWatcher);
        }
        // Also watch for global git config (on Windows: %USERPROFILE%\.gitconfig)
        const globalConfigPath = path.join(os.homedir(), '.gitconfig');
        if (fs.existsSync(globalConfigPath)) {
            const globalWatcher = vscode.workspace.createFileSystemWatcher(vscode.Uri.file(globalConfigPath).fsPath);
            globalWatcher.onDidChange(() => {
                setTimeout(() => updateStatusBar(), 500);
            });
            context.subscriptions.push(globalWatcher);
        }
    }
    function parseSSHConfig() {
        const configPath = path.join(os.homedir(), '.ssh', 'config');
        const hosts = new Map();
        if (!fs.existsSync(configPath)) {
            return hosts;
        }
        try {
            const content = fs.readFileSync(configPath, 'utf8');
            const lines = content.split('\n');
            let currentHost = null;
            for (const line of lines) {
                const trimmed = line.trim();
                // Skip comments and empty lines
                if (trimmed.startsWith('#') || trimmed === '') {
                    continue;
                }
                // New Host block
                if (trimmed.toLowerCase().startsWith('host ')) {
                    const hostName = trimmed.substring(5).trim().split(/\s+/)[0];
                    if (hostName && hostName !== '*') {
                        currentHost = { host: hostName };
                        hosts.set(hostName, currentHost);
                    }
                }
                else if (currentHost && trimmed.toLowerCase().startsWith('identityfile ')) {
                    // Extract identity file path
                    const identityFile = trimmed.substring(13).trim();
                    // Expand ~ to home directory and remove quotes
                    currentHost.identityFile = identityFile.replace(/^~/, os.homedir()).replace(/^"|"$/g, '');
                }
            }
        }
        catch (error) {
            console.error('Error parsing SSH config:', error);
        }
        return hosts;
    }
    async function getGitRemoteHost(cwd) {
        return new Promise((resolve) => {
            (0, child_process_1.exec)("git remote get-url origin", { cwd, encoding: 'utf8' }, (err, stdout) => {
                if (err) {
                    resolve(null);
                    return;
                }
                const remoteUrl = stdout.trim();
                // Extract host from git@host: or ssh://host/
                if (remoteUrl.startsWith('git@')) {
                    const match = remoteUrl.match(/^git@([^:]+):/);
                    resolve(match ? match[1] : null);
                }
                else if (remoteUrl.includes('ssh://')) {
                    const match = remoteUrl.match(/ssh:\/\/([^\/]+)/);
                    resolve(match ? match[1] : null);
                }
                else {
                    resolve(null);
                }
            });
        });
    }
    function checkUserMatchesSSHKey(userName, identityFilePath) {
        if (!identityFilePath) {
            return false;
        }
        // Extract key file name from path (e.g., "id_ed25519_personal" from full path)
        const keyFileName = path.basename(identityFilePath);
        const keyNameLower = keyFileName.toLowerCase();
        const userNameLower = userName.toLowerCase();
        // Specific matching rules based on user requirements:
        // "BlankUsername32" -> matches "id_ed25519_personal" (key contains "personal")
        // "GoAwayLoveStrike" -> matches "id_ed25519_work" (key contains "work")
        // Check if key contains "personal" - matches user names with "blank" or "username"
        if (keyNameLower.includes('personal')) {
            return userNameLower.includes('blank') ||
                userNameLower.includes('username') ||
                userNameLower.includes('personal');
        }
        // Check if key contains "work" - matches user names with "goaway" or "lovestrike"
        if (keyNameLower.includes('work')) {
            return userNameLower.includes('goaway') ||
                userNameLower.includes('lovestrike') ||
                userNameLower.includes('work');
        }
        // Fallback: Try matching by extracting meaningful parts from user name and key
        const userParts = userNameLower.match(/[a-z]+|\d+/g) || [];
        const keyParts = keyNameLower.split(/[_-]/).filter(p => p.length > 2);
        // Check if any user part matches any key part (excluding common prefixes like "id", "ed25519", etc.)
        const excludedParts = ['id', 'rsa', 'ed25519', 'ecdsa', 'dsa', 'key'];
        for (const userPart of userParts) {
            if (userPart.length < 3)
                continue; // Skip short parts
            for (const keyPart of keyParts) {
                if (excludedParts.includes(keyPart))
                    continue;
                if (userPart.includes(keyPart) || keyPart.includes(userPart)) {
                    return true;
                }
            }
        }
        return false;
    }
    async function checkSSHKeyMatchesUser(cwd, gitUserName) {
        const remoteHost = await getGitRemoteHost(cwd);
        if (!remoteHost) {
            return { matches: false };
        }
        const sshConfig = parseSSHConfig();
        const hostConfig = sshConfig.get(remoteHost);
        if (!hostConfig || !hostConfig.identityFile) {
            return { matches: false, host: remoteHost };
        }
        const matches = checkUserMatchesSSHKey(gitUserName, hostConfig.identityFile);
        return {
            matches,
            host: remoteHost,
            identityFile: hostConfig.identityFile
        };
    }
    async function updateStatusBar() {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0) {
            item.hide();
            if (configWatcher) {
                configWatcher.dispose();
                configWatcher = undefined;
            }
            return;
        }
        const cwd = folders[0].uri.fsPath;
        // Set up file watcher for this workspace
        setupWatcher(cwd);
        // Show loading state
        item.text = "$(sync~spin) Loading...";
        item.show();
        (0, child_process_1.exec)("git config user.name", { cwd, encoding: 'utf8', maxBuffer: 1024 * 1024 }, async (err, stdout, stderr) => {
            const gitUser = stdout ? stdout.trim() : '';
            if (err) {
                // Log error for debugging
                console.error('Git config error:', err.message);
                item.text = "$(account) Git Error";
                item.tooltip = `Error: ${err.message}\nFolder: ${path.basename(cwd)}`;
                item.show();
                return;
            }
            if (!gitUser) {
                item.text = "$(account) No Git User";
                item.tooltip = `No git user.name set for ${path.basename(cwd)}\nRun: git config user.name "Your Name"`;
                item.show();
                return;
            }
            // Get git user.email
            const emailResult = await new Promise((resolve) => {
                (0, child_process_1.exec)("git config user.email", { cwd, encoding: 'utf8', maxBuffer: 1024 * 1024 }, (emailErr, emailStdout) => {
                    resolve({
                        err: emailErr || null,
                        email: emailStdout ? emailStdout.trim() : ''
                    });
                });
            });
            const gitEmail = emailResult.email;
            // Check if email matches username (email should contain the username)
            const gitUserLower = gitUser.toLowerCase();
            const emailMatches = gitEmail && gitEmail.toLowerCase().includes(gitUserLower);
            // Check if SSH key matches the user
            const sshMatch = await checkSSHKeyMatchesUser(cwd, gitUser);
            let sshIcon = "$(lock)";
            let sshStatus = "\nSSH: Not using SSH or no match";
            let backgroundColor;
            let color;
            // Check if email or SSH doesn't match - both trigger warning background
            const hasMismatch = (sshMatch.host && sshMatch.identityFile && !sshMatch.matches) || !emailMatches;
            if (hasMismatch) {
                // Email or SSH doesn't match - use warning background
                backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
                color = new vscode.ThemeColor('statusBarItem.warningForeground');
                sshIcon = "$(error)";
                let mismatchDetails = [];
                if (sshMatch.host && sshMatch.identityFile && !sshMatch.matches) {
                    const keyName = path.basename(sshMatch.identityFile);
                    mismatchDetails.push(`SSH: ✗ No match (${sshMatch.host})\nKey: ${keyName}`);
                }
                if (!emailMatches) {
                    mismatchDetails.push(`Email: ✗ No match\nExpected: ${gitUser}@*\nGot: ${gitEmail || 'not set'}`);
                }
                sshStatus = '\n' + mismatchDetails.join('\n');
            }
            else if (sshMatch.matches && sshMatch.host && sshMatch.identityFile) {
                sshIcon = "$(key)";
                const keyName = path.basename(sshMatch.identityFile);
                sshStatus = `\nSSH: ✓ Matches (${sshMatch.host})\nKey: ${keyName}`;
                if (gitEmail) {
                    sshStatus += `\nEmail: ✓ Matches (${gitEmail})`;
                }
                // Set username-based text colors only if both SSH and email match
                if (gitUserLower.includes('blankusername') || gitUserLower.includes('blank')) {
                    // Blue for BlankUsername32 - use blue text color
                    color = '#0064C8'; // Blue color
                }
                else if (gitUserLower.includes('goawaylovestrike') || gitUserLower.includes('goaway') || gitUserLower.includes('lovestrike')) {
                    // Violet for GoAwayLoveStrike - use violet text color
                    color = '#8A2BE2'; // Violet color
                }
            }
            else {
                // No SSH match check or not using SSH - check email match
                if (emailMatches && gitEmail) {
                    sshStatus = `\nEmail: ✓ Matches (${gitEmail})`;
                }
                else if (!emailMatches) {
                    backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
                    color = new vscode.ThemeColor('statusBarItem.warningForeground');
                    sshStatus = `\nEmail: ✗ No match\nExpected: ${gitUser}@*\nGot: ${gitEmail || 'not set'}`;
                }
                // Set colors based on username only if email matches
                if (emailMatches) {
                    if (gitUserLower.includes('blankusername') || gitUserLower.includes('blank')) {
                        // Blue text color
                        color = '#0064C8'; // Blue color
                    }
                    else if (gitUserLower.includes('goawaylovestrike') || gitUserLower.includes('goaway') || gitUserLower.includes('lovestrike')) {
                        // Violet text color
                        color = '#8A2BE2'; // Violet color
                    }
                }
            }
            // Apply colors
            if (backgroundColor) {
                item.backgroundColor = backgroundColor;
            }
            else {
                // Reset to default if no color set
                item.backgroundColor = undefined;
            }
            if (color) {
                item.color = color;
            }
            else {
                item.color = undefined;
            }
            // For bold/alert effect when SSH doesn't match, use alert icon and make text more prominent
            // Also add color indicators for username-based colors
            let displayText = `$(account) ${gitUser} ${sshIcon}`;
            if (sshMatch.host && sshMatch.identityFile && !sshMatch.matches) {
                displayText = `$(alert) ⚠ ${gitUser} ${sshIcon}`;
            }
            else if (gitUserLower.includes('blankusername') || gitUserLower.includes('blank')) {
                // Add blue indicator
                displayText = `🔵 $(account) ${gitUser} ${sshIcon}`;
            }
            else if (gitUserLower.includes('goawaylovestrike') || gitUserLower.includes('goaway') || gitUserLower.includes('lovestrike')) {
                // Add purple/violet indicator  
                displayText = `🟣 $(account) ${gitUser} ${sshIcon}`;
            }
            item.text = displayText;
            item.tooltip = `Git user.name: ${gitUser}${sshStatus}\nClick to refresh`;
            item.show();
        });
    }
    const refresh = vscode.commands.registerCommand("gitUserStatus.refresh", updateStatusBar);
    context.subscriptions.push(refresh);
    // Command to install git pre-commit hook
    const installHook = vscode.commands.registerCommand("gitUserStatus.installHook", async () => {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0) {
            vscode.window.showErrorMessage("No workspace folder open");
            return;
        }
        const cwd = folders[0].uri.fsPath;
        const scriptPath = path.join(context.extensionPath, 'scripts', 'setup-git-hook.js');
        try {
            const { stdout, stderr } = await new Promise((resolve, reject) => {
                (0, child_process_1.exec)(`node "${scriptPath}"`, { cwd, encoding: 'utf8' }, (err, stdout, stderr) => {
                    if (err)
                        reject(err);
                    else
                        resolve({ stdout, stderr });
                });
            });
            vscode.window.showInformationMessage("Git pre-commit hook installed! It will check user.name, email, and SSH key before each commit.", "OK");
        }
        catch (error) {
            vscode.window.showErrorMessage(`Failed to install git hook: ${error.message}`, "OK");
        }
    });
    context.subscriptions.push(installHook);
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
        updateStatusBar();
    });
    vscode.window.onDidChangeActiveTextEditor(updateStatusBar);
    updateStatusBar();
}
function deactivate() { }
