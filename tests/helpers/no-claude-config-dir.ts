/**
 * Whoever runs the suite may have `CLAUDE_CONFIG_DIR` set, which moves the files of Claude Code out of the throwaway home of a test. A suite that wants the
 * variable sets its own.
 */
delete process.env.CLAUDE_CONFIG_DIR;
