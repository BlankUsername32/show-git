"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = require("vscode");
const child_process_1 = require("child_process");
const path = require("path");
function activate(context) {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    item.command = "gitUserStatus.refresh";
    context.subscriptions.push(item);
    function updateStatusBar() {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0) {
            item.hide();
            return;
        }
        const cwd = folders[0].uri.fsPath;
        (0, child_process_1.exec)("git config user.name", { cwd }, (err, stdout) => {
            const gitUser = stdout.trim();
            if (err || !gitUser) {
                item.text = "$(account) No Git User";
                item.tooltip = `No git user.name set for ${path.basename(cwd)}`;
            }
            else {
                item.text = `$(account) ${gitUser}`;
                item.tooltip = `Git user.name for ${path.basename(cwd)}`;
            }
            item.show();
        });
    }
    const refresh = vscode.commands.registerCommand("gitUserStatus.refresh", updateStatusBar);
    context.subscriptions.push(refresh);
    vscode.workspace.onDidChangeWorkspaceFolders(updateStatusBar);
    vscode.window.onDidChangeActiveTextEditor(updateStatusBar);
    updateStatusBar();
}
function deactivate() { }
