#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

function execCommand(command, cwd) {
  try {
    return execSync(command, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  } catch (error) {
    return null;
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
      
      if (trimmed.startsWith('#') || trimmed === '') {
        continue;
      }

      if (trimmed.toLowerCase().startsWith('host ')) {
        const hostName = trimmed.substring(5).trim().split(/\s+/)[0];
        if (hostName && hostName !== '*') {
          currentHost = { host: hostName };
          hosts.set(hostName, currentHost);
        }
      } else if (currentHost && trimmed.toLowerCase().startsWith('identityfile ')) {
        const identityFile = trimmed.substring(13).trim();
        currentHost.identityFile = identityFile.replace(/^~/, os.homedir()).replace(/^"|"$/g, '');
      }
    }
  } catch (error) {
    console.error('Error parsing SSH config:', error);
  }

  return hosts;
}

function getGitRemoteHost(cwd) {
  try {
    const remoteUrl = execCommand('git remote get-url origin', cwd);
    if (!remoteUrl) return null;
    
    if (remoteUrl.startsWith('git@')) {
      const match = remoteUrl.match(/^git@([^:]+):/);
      return match ? match[1] : null;
    } else if (remoteUrl.includes('ssh://')) {
      const match = remoteUrl.match(/ssh:\/\/([^\/]+)/);
      return match ? match[1] : null;
    }
  } catch (error) {
    // Not using SSH or no remote
  }
  return null;
}

function checkUserMatchesSSHKey(userName, identityFilePath) {
  if (!identityFilePath) {
    return false;
  }

  const keyFileName = path.basename(identityFilePath);
  const keyNameLower = keyFileName.toLowerCase();
  const userNameLower = userName.toLowerCase();

  if (keyNameLower.includes('personal')) {
    return userNameLower.includes('blank') || 
           userNameLower.includes('username') ||
           userNameLower.includes('personal');
  }
  
  if (keyNameLower.includes('work')) {
    return userNameLower.includes('goaway') || 
           userNameLower.includes('lovestrike') ||
           userNameLower.includes('work');
  }

  const userParts = userNameLower.match(/[a-z]+|\d+/g) || [];
  const keyParts = keyNameLower.split(/[_-]/).filter(p => p.length > 2);
  
  const excludedParts = ['id', 'rsa', 'ed25519', 'ecdsa', 'dsa', 'key'];
  for (const userPart of userParts) {
    if (userPart.length < 3) continue;
    for (const keyPart of keyParts) {
      if (excludedParts.includes(keyPart)) continue;
      if (userPart.includes(keyPart) || keyPart.includes(userPart)) {
        return true;
      }
    }
  }

  return false;
}

// Main check function
function checkGitConfig() {
  const cwd = process.cwd();
  
  // Check if this is a git repository
  if (!fs.existsSync(path.join(cwd, '.git'))) {
    console.error('Not a git repository');
    process.exit(1);
  }

  // Get git config
  const gitUser = execCommand('git config user.name', cwd);
  const gitEmail = execCommand('git config user.email', cwd);

  if (!gitUser) {
    console.error('❌ Git user.name is not set');
    process.exit(1);
  }

  if (!gitEmail) {
    console.error('❌ Git user.email is not set');
    process.exit(1);
  }

  const gitUserLower = gitUser.toLowerCase();
  const emailMatches = gitEmail.toLowerCase().includes(gitUserLower);

  // Check SSH
  const remoteHost = getGitRemoteHost(cwd);
  let sshMatches = true;
  let sshMessage = '';

  if (remoteHost) {
    const sshConfig = parseSSHConfig();
    const hostConfig = sshConfig.get(remoteHost);

    if (hostConfig && hostConfig.identityFile) {
      sshMatches = checkUserMatchesSSHKey(gitUser, hostConfig.identityFile);
      if (!sshMatches) {
        sshMessage = `\n  SSH: Using key ${path.basename(hostConfig.identityFile)} which doesn't match "${gitUser}"`;
      }
    }
  }

  // Report results
  const errors = [];
  
  if (!emailMatches) {
    errors.push(`❌ Email mismatch: "${gitEmail}" doesn't match username "${gitUser}"`);
    errors.push(`   Expected: ${gitUser}@*`);
  }

  if (remoteHost && !sshMatches) {
    errors.push(`❌ SSH key mismatch: ${sshMessage}`);
  }

  if (errors.length > 0) {
    console.error('\n🚫 Commit blocked: Git configuration mismatch detected\n');
    errors.forEach(err => console.error(err));
    console.error(`\nCurrent config:`);
    console.error(`  user.name: ${gitUser}`);
    console.error(`  user.email: ${gitEmail}`);
    if (remoteHost) {
      const sshConfig = parseSSHConfig();
      const hostConfig = sshConfig.get(remoteHost);
      if (hostConfig && hostConfig.identityFile) {
        console.error(`  SSH key: ${path.basename(hostConfig.identityFile)}`);
      }
    }
    console.error(`\nPlease fix your git configuration before committing.`);
    process.exit(1);
  }

  // All checks passed
  console.log('✅ Git configuration verified');
  console.log(`  user.name: ${gitUser}`);
  console.log(`  user.email: ${gitEmail}`);
  if (remoteHost) {
    const sshConfig = parseSSHConfig();
    const hostConfig = sshConfig.get(remoteHost);
    if (hostConfig && hostConfig.identityFile) {
      console.log(`  SSH key: ${path.basename(hostConfig.identityFile)}`);
    }
  }
  process.exit(0);
}

checkGitConfig();

