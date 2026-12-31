import { expect, test } from 'bun:test';
import { suggestJava } from '../src/utils/suggestJava';

test('should suggest a Java version that can run the game', () => {
  expect(['26.1', '1.21.4', '1.20.5', '1.20.4', '1.16.5', '1.8.9'].map(suggestJava)).toEqual(['25', '21', '21', '17', '11', '8']);
});
