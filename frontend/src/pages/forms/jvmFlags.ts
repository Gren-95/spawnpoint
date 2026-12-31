export interface JvmFlag {
  name: string;
  title: string;
  summary: string;
  flags: string[];
  group?: 'collector'; // Java refuses to start with two of these.
  minJava?: number;
  worksOnGraal?: boolean;
}

export const JVM_FLAGS: JvmFlag[] = [
  {
    name: 'UseG1GC', title: 'G1 garbage collector', group: 'collector', flags: ['-XX:+UseG1GC'],
    summary: 'Clears unused memory in short bursts. The right choice for most servers.',
  },
  {
    name: 'UseZGC', title: 'ZGC garbage collector', group: 'collector', minJava: 21, worksOnGraal: false,
    flags: ['-XX:+UseZGC', '-XX:+ZGenerational'],
    summary: 'Clears memory with almost no freezes, but uses more memory and CPU. Try it for big modpacks with 8 GB or more. Replaces G1.',
  },
  {
    name: 'MaxGCPauseMillis', title: 'Pause target', flags: ['-XX:MaxGCPauseMillis=200'],
    summary: 'Asks G1 to keep each freeze under 200 ms. It is a goal, not a promise. ZGC ignores it.',
  },
  {
    name: 'ParallelRefProcEnabled', title: 'Parallel cleanup', flags: ['-XX:+ParallelRefProcEnabled'],
    summary: 'Uses several CPU cores for one part of the cleanup, which shortens freezes. Safe to leave on.',
  },
  {
    name: 'UseStringDeduplication', title: 'Share repeated text', flags: ['-XX:+UseStringDeduplication'],
    summary: 'Keeps one copy of identical text in memory. Can save some memory in large modpacks for a little CPU.',
  },
  {
    name: 'UseCompactObjectHeaders', title: 'Smaller objects', minJava: 25, flags: ['-XX:+UseCompactObjectHeaders'],
    summary: 'Makes every object in memory a little smaller, so the same world needs less memory.',
  },
  {
    name: 'HeapDumpOnOutOfMemoryError', title: 'Save a memory dump on crash', flags: ['-XX:+HeapDumpOnOutOfMemoryError'],
    summary: 'Writes a file for finding memory leaks when the server runs out of memory. The file can be as big as the server\'s memory.',
  },
];

const GRAAL_SUFFIX = '-graal';
const FIRST_JAVA_ALWAYS_GENERATIONAL = 24;

const tokenize = (flags: string) => flags.split(/\s+/).filter(Boolean);
const flagName = (token: string) => token.replace(/^-XX:[+-]?/, '').split('=')[0];
const namesOf = ({ flags }: JvmFlag) => flags.map(flagName);

export function isFlagOn(flags: string, { name }: JvmFlag): boolean {
  return tokenize(flags).some((token) => flagName(token) === name && !token.startsWith('-XX:-'));
}

/** Why this Java version cannot use the flag, or undefined when it can. */
export function unavailableReason({ minJava = 0, worksOnGraal = true }: JvmFlag, javaVersion: string): string | undefined {
  if (parseInt(javaVersion, 10) < minJava) return `Needs Java ${minJava} or newer`;
  if (!worksOnGraal && javaVersion.endsWith(GRAAL_SUFFIX)) return 'Turns off the GraalVM compiler';
  return undefined;
}

export function setFlag(flags: string, flag: JvmFlag, isOn: boolean, javaVersion: string): string {
  const replaced = JVM_FLAGS.filter((other) => other === flag || (isOn && flag.group && other.group === flag.group));
  const removedNames = new Set(replaced.flatMap(namesOf));
  const kept = tokenize(flags).filter((token) => !removedNames.has(flagName(token)));
  if (!isOn) return kept.join(' ');
  const isAlwaysGenerational = parseInt(javaVersion, 10) >= FIRST_JAVA_ALWAYS_GENERATIONAL;
  const added = flag.flags.filter((token) => !(isAlwaysGenerational && flagName(token) === 'ZGenerational'));
  return [...(flag.group ? added : kept), ...(flag.group ? kept : added)].join(' ');
}

/** Mistakes that stop the server from starting or quietly do the wrong thing. */
export function findFlagProblems(flags: string, javaVersion: string): string[] {
  const enabled = JVM_FLAGS.filter((flag) => isFlagOn(flags, flag));
  const problems = enabled.flatMap((flag) => {
    const reason = unavailableReason(flag, javaVersion);
    return reason ? [`${flag.title}: ${reason.toLowerCase().replace('java', 'Java').replace('graalvm', 'GraalVM')}.`] : [];
  });
  if (enabled.filter(({ group }) => group === 'collector').length > 1) {
    problems.push('Two garbage collectors are on. The server will not start until you remove one.');
  }
  if (tokenize(flags).some((token) => /^-Xm[sx]/.test(token))) {
    problems.push('Use the Memory field instead of -Xmx or -Xms.');
  }
  return problems;
}
