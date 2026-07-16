const fs = require('fs');
const path = require('path');

const dir = 'c:\\Users\\mattp\\OneDrive\\Desktop\\Projects\\fortlox_webapp\\app';

function walk(currentDir) {
    const files = fs.readdirSync(currentDir);
    for (const file of files) {
        const fullPath = path.join(currentDir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
            walk(fullPath);
        } else if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx') || fullPath.endsWith('.js') || fullPath.endsWith('.jsx')) {
            let content = fs.readFileSync(fullPath, 'utf8');
            let changed = false;
            
            if (content.includes('Fort Lox Delivery')) {
                content = content.replace(/Fort Lox Delivery/g, 'Fort Lox');
                changed = true;
            }
            if (content.includes('Customer Pick Up')) {
                content = content.replace(/Customer Pick Up/g, 'Customer');
                changed = true;
            }
            
            if (changed) {
                fs.writeFileSync(fullPath, content, 'utf8');
                console.log('Updated:', fullPath);
            }
        }
    }
}

walk(dir);
console.log('Done replacing strings.');
