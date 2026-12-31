import { describe, expect, test } from 'bun:test';
import { JVM_FLAGS, findFlagProblems, isFlagOn, setFlag } from '../src/pages/forms/jvmFlags';

const DEFAULTS = '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200';
const flag = (name: string) => JVM_FLAGS.find((entry) => entry.name === name)!;

describe('changing flags', () => {
  test('should swap the collector and keep the other flags', () => {
    const zgc = setFlag(DEFAULTS, flag('UseZGC'), true, '21');
    expect(zgc).toBe('-XX:+UseZGC -XX:+ZGenerational -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200');
    expect(setFlag(zgc, flag('UseG1GC'), true, '21')).toBe(DEFAULTS);
  });
  test('should leave out the generational flag that Java 25 dropped', () => {
    expect(setFlag('', flag('UseZGC'), true, '25')).toBe('-XX:+UseZGC');
  });
  test('should remove a flag whatever its value and keep unknown ones', () => {
    expect(setFlag('-Dfoo=bar  -XX:MaxGCPauseMillis=50', flag('MaxGCPauseMillis'), false, '21')).toBe('-Dfoo=bar');
  });
  test('should replace a flag that was turned off by hand', () => {
    expect(isFlagOn('-XX:-UseStringDeduplication', flag('UseStringDeduplication'))).toBe(false);
    expect(setFlag('-XX:-UseStringDeduplication', flag('UseStringDeduplication'), true, '21')).toBe('-XX:+UseStringDeduplication');
  });
});

describe('finding problems', () => {
  test('should accept the defaults on every Java version', () => {
    for (const java of ['8', '11', '17', '21', '21-graal', '22', '25']) expect(findFlagProblems(DEFAULTS, java)).toEqual([]);
  });
  test('should warn about two collectors', () => {
    expect(findFlagProblems('-XX:+UseG1GC -XX:+UseZGC', '21')).toHaveLength(1);
  });
  test('should warn when the Java version cannot use a flag', () => {
    expect(findFlagProblems('-XX:+UseZGC -XX:+ZGenerational', '17')).toEqual(['ZGC garbage collector: needs Java 21 or newer.']);
    expect(findFlagProblems('-XX:+UseZGC', '21-graal')).toEqual(['ZGC garbage collector: turns off the GraalVM compiler.']);
  });
  test('should warn about memory set by hand', () => expect(findFlagProblems('-Xmx4G', '21')).toHaveLength(1));
});
