#!/usr/bin/env node
const fs = require('fs');

let code = fs.readFileSync('apex-quicklog-fix.js', 'utf8');

const oldBlock = `            // Parse what they already typed to keep the duration
            const parsed = quickLogParse(inp.value);
            let suffix = "";
            if (parsed.minutes > 0) {
                suffix = " " + parsed.minutes + "m";
            }

            // Fill the input: "TopicName 45m "
            inp.value = t.topic + suffix + " ";`;

const newBlock = `            // Parse what they already typed to keep the duration & fragment
            const parsed = quickLogParse(inp.value);
            let suffix = "";
            if (parsed.minutes > 0) {
                suffix = " " + parsed.minutes + "m";
            }
            
            let fragPart = "";
            if (typeof _fragmentSplit === "function") {
                const split = _fragmentSplit(parsed.topicText);
                if (split && split.fragment) {
                    fragPart = ": " + split.fragment;
                }
            }

            // Fill the input: "TopicName: fragment 45m "
            inp.value = t.topic + fragPart + suffix + " ";`;

if (code.includes(oldBlock)) {
    code = code.replace(oldBlock, newBlock);
    fs.writeFileSync('apex-quicklog-fix.js', code);
    console.log('✅ Patched apex-quicklog-fix.js to preserve fragments');
} else {
    console.log('⚠️ Could not find exact block in apex-quicklog-fix.js. It might already be patched.');
}