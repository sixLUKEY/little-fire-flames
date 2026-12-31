// This entry point deliberately imports no SQL, AWS or application clients.
import { readFileSync, writeFileSync } from 'node:fs';
import { convert, decode, prepareRollback } from './transfer-core';

export function run(args: string[]) {
  const [mode, input, output] = args;
  if (
    !input ||
    !(
      (mode === 'validate' && args.length === 2) ||
      ((mode === 'encode' || mode === 'decode') && args.length === 3 && output)
    )
  ) {
    throw new Error('Invalid arguments');
  }
  const data = JSON.parse(readFileSync(input, 'utf8'));
  const reverse =
    mode === 'decode' || (mode === 'validate' && Array.isArray(data));
  const result = reverse ? decode(data) : convert(data);
  if (Array.isArray(result)) decode(result);
  else prepareRollback(result);
  if (mode !== 'validate') {
    writeFileSync(output, JSON.stringify(result) + '\n', {
      flag: 'wx',
      mode: 0o600,
    });
  }
}
if (require.main === module) {
  try {
    run(process.argv.slice(2));
    console.log('Transfer checks passed.');
  } catch {
    // Input paths and exceptions can contain learner data.
    console.error(
      'Transfer refused. Check the export, arguments and destination. See scripts/transfer.md.'
    );
    process.exitCode = 1;
  }
}
