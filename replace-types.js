const fs = require('fs');
const path = require('path');

const dir = 'c:\\Users\\mattp\\OneDrive\\Desktop\\Projects\\fortlox_webapp\\app';

function replaceInFile(fullPath) {
    let content = fs.readFileSync(fullPath, 'utf8');
    let original = content;

    // 1. Box Return - Retrieval -> Customer Retrieval
    content = content.replace(/['"`]Box Return - Retrieval['"`]/g, "'Customer Retrieval'");
    
    // 2. Box Return - Intake -> Box Return
    content = content.replace(/['"`]Box Return - Intake['"`]/g, "'Box Return'");
    
    // 3. New Box Customer Pickup -> New Box
    content = content.replace(/['"`]New Box Customer Pickup['"`]/g, "'New Box'");

    // 4. New Box Delivery -> New Box
    content = content.replace(/['"`]New Box Delivery['"`]/g, "'New Box'");

    // 5. New Box Pickup -> New Box
    content = content.replace(/['"`]New Box Pickup['"`]/g, "'New Box'");

    // 6. Retrieval -> Customer Retrieval
    content = content.replace(/['"`]Retrieval['"`]/g, "'Customer Retrieval'");

    // 7. Intake -> Fort Lox Retrieval
    content = content.replace(/['"`]Intake['"`]/g, "'Fort Lox Retrieval'");

    if (content !== original) {
        fs.writeFileSync(fullPath, content, 'utf8');
        console.log('Updated:', fullPath);
    }
}

function walk(currentDir) {
    const files = fs.readdirSync(currentDir);
    for (const file of files) {
        const fullPath = path.join(currentDir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
            walk(fullPath);
        } else if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx') || fullPath.endsWith('.js') || fullPath.endsWith('.jsx')) {
            replaceInFile(fullPath);
        }
    }
}

walk(dir);
console.log('Done replacing order types.');
