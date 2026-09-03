const fs = require('fs');
const readline = require('readline');

async function processLog() {
  const fileStream = fs.createReadStream('C:\\Users\\aadit\\.gemini\\antigravity-ide\\brain\\70cc02e8-5bc1-4e4a-a73d-f5415dbe5aef\\.system_generated\\logs\\transcript.jsonl');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let lines = fs.readFileSync('C:\\Users\\aadit\\DotWav Sheets\\app.js', 'utf8').split('\n');

  for await (const lineStr of rl) {
    try {
      const entry = JSON.parse(lineStr);
      // STOP before the bad step (219)
      if (entry.step_index >= 219) {
        break;
      }
      if (entry.tool_calls) {
        for (const tc of entry.tool_calls) {
          if (tc.name === 'replace_file_content' || tc.name === 'multi_replace_file_content') {
            const args = tc.args || {};
            const target = args.TargetFile || args.AbsolutePath || '';
            if (target.includes('app.js')) {
              let chunks = [];
              if (tc.name === 'replace_file_content') {
                chunks = [{
                  StartLine: args.StartLine,
                  EndLine: args.EndLine,
                  ReplacementContent: args.ReplacementContent
                }];
              } else if (tc.name === 'multi_replace_file_content') {
                chunks = JSON.parse(args.ReplacementChunks);
              }

              // Sort chunks descending by StartLine so line numbers don't shift for earlier chunks!
              chunks.sort((a, b) => b.StartLine - a.StartLine);

              for (const chunk of chunks) {
                const s = chunk.StartLine - 1;
                const e = chunk.EndLine - 1;
                const replLines = chunk.ReplacementContent.split('\n');
                lines.splice(s, e - s + 1, ...replLines);
              }
              console.log(`Applied step ${entry.step_index}`);
            }
          }
        }
      }
    } catch (e) {
      console.error(e);
    }
  }
  
  fs.writeFileSync('C:\\Users\\aadit\\DotWav Sheets\\app.js', lines.join('\n'));
  console.log("Successfully rebuilt app.js");
}

processLog();
