// secondsFlag: --timeout and --test-exit-after take a finite positive number of seconds that
// setTimeout can hold; a flag without its value refuses instead of running on the default.
// Run: pnpm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { secondsFlag } from "../src/cli/args.ts";

test("secondsFlag: absent is undefined, a positive number is returned", () => {
  assert.equal(secondsFlag(["--dry-run"], "--timeout"), undefined);
  assert.equal(secondsFlag(["--timeout", "600"], "--timeout"), 600);
  assert.equal(secondsFlag(["--timeout", "0.5", "--dry-run"], "--timeout"), 0.5);
});

test("secondsFlag: refuses a value that is not a finite positive number setTimeout can hold", () => {
  for (const v of ["0", "-5", "abc", "10m", "NaN", "Infinity", "1e309", "3000000"]) {
    assert.throws(() => secondsFlag(["--timeout", v], "--timeout"), /--timeout must be/, v);
  }
});

test("secondsFlag: refuses a flag with no value, at the end or before another flag", () => {
  assert.throws(() => secondsFlag(["--timeout"], "--timeout"), /--timeout needs a value/);
  assert.throws(() => secondsFlag(["--test-exit-after", "--dry-run"], "--test-exit-after"), /--test-exit-after needs a value/);
});
