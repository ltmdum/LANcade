// Stands in for lancade-server in test-download.js's tests: prints the three startup lines,
// serves the page given as its argument, and exits 0 on SIGTERM.
import http from 'http';

const server = http.createServer((request, response) => response.end(process.argv[2]));
server.listen(0, '127.0.0.1', () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  console.log(`Listening on ${base}\nPlayer URL: ${base}/play/abc\nGame Master URL: ${base}/gm/def`);
});
process.on('SIGTERM', () => process.exit(0));
