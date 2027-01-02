/** Long shell commands as they come up in ordinary work, each a here-document that writes a file of about `SIZE` characters. */
export const SIZE = 200_000;

const fill = (size: number, piece: (at: number) => string): string => {
  let text = '';
  for (let at = 0; text.length < size; at++) text += piece(at);
  return text;
};
const heredoc = (file: string, body: string): string => `cat > ${file} <<'EOF'\n${body}\nEOF\n`;

export const sourceCode = heredoc('src/view.tsx', fill(SIZE, at =>
  `export function view${at}(rows: Row[]): string {\n  const shown = rows.filter(row => row.size > ${at} && !row.hidden);\n  return shown.map(row => \`<li key="\${row.id}">\${row.name || 'none'}</li>\`).join('\\n');\n}\n\n`));

export const markdown = heredoc('docs/guide.md', fill(SIZE, at =>
  `## Step ${at}\n\nOpen the [settings](./settings.md) page -> choose a folder, then save your work.\n\n> A note: the "format" of a date is set per user.\n\n| Key | Value |\n|---|---|\n| name | item ${at} |\n\n`));

export const json = heredoc('data.json', `[${fill(SIZE, at => `{"id":${at},"name":"item ${at}","path":"src/a/${at}.ts","tags":["a","b"],"html":"<p>x</p>"},`)}{}]`);

/** A page about git: the words `git push` on 300 separate lines of an otherwise long text. */
export const gitPage = heredoc('docs/git.md', fill(SIZE, at =>
  `${at % 3 === 0 && at < 900 ? 'Use git push to send your commits to the remote.\n' : 'A branch is a name for a line of work, and a commit is a snapshot of it.\n'}`));
