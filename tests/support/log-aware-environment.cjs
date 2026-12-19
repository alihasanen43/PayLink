/* eslint-disable @typescript-eslint/no-require-imports, no-undef --
   Jest loads custom test environments as CommonJS, so require/module are intentional here. */
const { TestEnvironment } = require('jest-environment-node');

/**
 * Node test environment that records whether the current test failed, so the
 * log-capture setup file can print buffered application logs only when they help.
 */
class LogAwareEnvironment extends TestEnvironment {
  async handleTestEvent(event) {
    if (event.name === 'test_start') {
      this.global.__PAYLINK_TEST_FAILED__ = false;
    } else if (event.name === 'test_fn_failure' || event.name === 'hook_failure') {
      this.global.__PAYLINK_TEST_FAILED__ = true;
    }
  }
}

module.exports = LogAwareEnvironment;