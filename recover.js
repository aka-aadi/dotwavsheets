const fs = require('fs');
const readline = require('readline');

async function processLog() {
  const fileStream = fs.createReadStream('C:\\Users\\aadit\\.gemini\\antigravity-ide\\brain\\70cc02e8-5bc1-4e4a-a73d-f5415dbe5aef\\.system_generated\\logs\\transcript.jsonl');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let bestAppJsContent = '';

  for await (const line of rl) {
    try {
      const entry = JSON.parse(line);
      if (entry.tool_calls) {
        for (const tc of entry.tool_calls) {
          if (tc.name === 'write_to_file' || tc.name === 'replace_file_content' || tc.name === 'multi_replace_file_content') {
            const args = tc.args || {};
            const target = args.TargetFile || args.AbsolutePath || '';
            if (target.includes('app.js')) {
              console.log(`Step ${entry.step_index}: ${tc.name} on app.js`);
              if (tc.name === 'write_to_file') {
                bestAppJsContent = args.CodeContent;
              }
            }
          }
        }
      }
    } catch (e) {}
  }
  
  if (bestAppJsContent) {
    console.log("Found write_to_file with length: " + bestAppJsContent.length);
    fs.writeFileSync('C:\\Users\\aadit\\DotWav Sheets\\app.js.recovered', bestAppJsContent);
  } else {
    console.log("No full write_to_file found.");
  }
}

processLog();
