/**
 * Starts Flask from /backend with the first Python that works (Windows: py -3, then python).
 */
const { spawn } = require('child_process');
const path = require('path');

const backendDir = path.resolve(__dirname, '..', 'backend');
const tryCmds =
  process.platform === 'win32'
    ? [
        ['py', ['-3', 'app.py']],
        ['python', ['app.py']],
      ]
    : [
        ['python3', ['app.py']],
        ['python', ['app.py']],
      ];

function tryNext(i) {
  if (i >= tryCmds.length) {
    console.error(
      '\nCould not start backend: no Python found.\n' +
        '  Windows: install Python 3, then run: cd backend && py -3 app.py\n' +
        '  Or: cd backend && python app.py\n',
    );
    process.exit(1);
  }
  const [cmd, args] = tryCmds[i];
  const child = spawn(cmd, args, {
    cwd: backendDir,
    stdio: 'inherit',
    shell: true,
  });
  child.on('error', err => {
    if (err.code === 'ENOENT') {
      tryNext(i + 1);
    } else {
      console.error(err);
      process.exit(1);
    }
  });
  child.on('exit', code => process.exit(code === null ? 1 : code));
}

tryNext(0);
