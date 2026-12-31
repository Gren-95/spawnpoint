import fs from 'fs';
import path from 'path';
import { CrashIssue } from '../types';

export function analyzeCrash(consoleBuf: string[], serverDir: string): CrashIssue[] {
  const issues: CrashIssue[] = [];
  const buf = consoleBuf.join('\n');

  // Client-only mod: "X (modid) has failed to load correctly" + "invalid dist DEDICATED_SERVER"
  if (/invalid dist DEDICATED_SERVER/i.test(buf)) {
    const failedModRe = /([^\n]+)\s+has\s+failed\s+to\s+load\s+correctly/gi;
    let match: RegExpExecArray | null;
    while ((match = failedModRe.exec(buf)) !== null) {
      const label = match[1].trim();
      const idMatch = label.match(/\(([^)]+)\)\s*$/);
      const modId = idMatch?.[1] ?? label;
      const displayName = idMatch ? label.replace(/\s*\([^)]+\)\s*$/, '').trim() : label;

      // Find the jar file in the mods directory
      let modFile: string | undefined;
      const modsDir = path.join(serverDir, 'mods');
      if (fs.existsSync(modsDir)) {
        const jars = fs.readdirSync(modsDir).filter((f) => f.endsWith('.jar'));
        modFile = jars.find((j) => j.toLowerCase().includes(modId.toLowerCase()));
      }

      issues.push({
        type: 'client_only_mod',
        message: `"${displayName}" is a client-only mod.`,
        modId,
        modFile,
        fixable: !!modFile,
      });
    }
  }

  // Java version mismatch — Fabric/Forge explicit message
  const javaMatch = buf.match(/requires javaVersion ([\d.]+) or above.*?but ([\d.]+) is available/i);
  if (javaMatch) {
    issues.push({
      type: 'java_version',
      message: `Needs Java ${javaMatch[1]} or newer, not ${javaMatch[2]}. Change it in Settings.`,
      fixable: false,
    });
  }

  // Java version mismatch — raw JVM UnsupportedClassVersionError
  // class file version 69.0 = Java 25, formula: java = classVer - 44
  const classVerMatch = buf.match(/class file version (\d+)\.0.*?recognizes class file versions up to (\d+)\.0/i)
    ?? buf.match(/recognizes class file versions up to (\d+)\.0.*?class file version (\d+)\.0/i);
  if (classVerMatch && !javaMatch) {
    const [, a, b] = classVerMatch;
    const required = parseInt(a) - 44;
    const current  = parseInt(b) - 44;
    issues.push({
      type: 'java_version',
      message: `Needs Java ${required}, not ${current}. Change it in Settings.`,
      fixable: false,
    });
  }

  // Out of memory
  if (/OutOfMemoryError/i.test(buf)) {
    issues.push({
      type: 'out_of_memory',
      message: 'Out of memory. Give it more in Settings.',
      fixable: false,
    });
  }

  if (issues.length === 0) {
    issues.push({
      type: 'unknown',
      message: 'Unknown crash. Check the console.',
      fixable: false,
    });
  }

  return issues;
}
